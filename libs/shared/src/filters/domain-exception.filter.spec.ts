import { DomainExceptionFilter } from './domain-exception.filter';
import { ArgumentsHost, HttpException, HttpStatus } from '@nestjs/common';
import { NotFoundException } from '../exceptions/not-found.exception';
import { ConflictException } from '../exceptions/conflict.exception';
import { ValidationException } from '../exceptions/validation.exception';
import { ForbiddenException } from '../exceptions/forbidden.exception';
import { DomainException } from '../exceptions/base.exception';

const mockResponse = () => {
  const res: any = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
};

const mockHost = (res: any): ArgumentsHost =>
  ({
    switchToHttp: () => ({
      getResponse: () => res,
      getRequest: () => ({ url: '/test-path' }),
    }),
  } as unknown as ArgumentsHost);

describe('DomainExceptionFilter', () => {
  let filter: DomainExceptionFilter;

  beforeEach(() => { filter = new DomainExceptionFilter(); });

  it('should map NotFoundException to 404', () => {
    const res = mockResponse();
    filter.catch(new NotFoundException('Patient', 'uuid-1'), mockHost(res));
    expect(res.status).toHaveBeenCalledWith(HttpStatus.NOT_FOUND);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      success: false,
      error: expect.objectContaining({ code: 'NOT_FOUND' }),
    }));
  });

  it('should map ConflictException to 409', () => {
    const res = mockResponse();
    filter.catch(new ConflictException('Duplicate email'), mockHost(res));
    expect(res.status).toHaveBeenCalledWith(HttpStatus.CONFLICT);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      error: expect.objectContaining({ code: 'CONFLICT' }),
    }));
  });

  it('should map ValidationException to 422', () => {
    const res = mockResponse();
    filter.catch(new ValidationException('Invalid field'), mockHost(res));
    expect(res.status).toHaveBeenCalledWith(HttpStatus.UNPROCESSABLE_ENTITY);
  });

  it('should map ForbiddenException to 403', () => {
    const res = mockResponse();
    filter.catch(new ForbiddenException('No access'), mockHost(res));
    expect(res.status).toHaveBeenCalledWith(HttpStatus.FORBIDDEN);
  });

  it('should map ForbiddenException with default message to 403', () => {
    const res = mockResponse();
    filter.catch(new ForbiddenException(), mockHost(res));
    expect(res.status).toHaveBeenCalledWith(HttpStatus.FORBIDDEN);
    expect(res.json.mock.calls[0][0].error.message).toBe('Access denied');
  });

  it('should map generic DomainException to 400', () => {
    const res = mockResponse();
    class CustomDomainError extends DomainException {
      constructor() { super('Custom error', 'CUSTOM'); }
    }
    filter.catch(new CustomDomainError(), mockHost(res));
    expect(res.status).toHaveBeenCalledWith(HttpStatus.BAD_REQUEST);
  });

  it('should map NestJS HttpException correctly', () => {
    const res = mockResponse();
    filter.catch(new HttpException({ message: 'Bad input', error: 'Bad Request' }, 400), mockHost(res));
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ success: false }));
  });

  it('should map NestJS HttpException with string message', () => {
    const res = mockResponse();
    filter.catch(new HttpException('Unauthorized', 401), mockHost(res));
    expect(res.status).toHaveBeenCalledWith(401);
  });

  it('should map NestJS HttpException with array message', () => {
    const res = mockResponse();
    filter.catch(
      new HttpException({ message: ['field is required', 'field must be string'] }, 400),
      mockHost(res),
    );
    expect(res.status).toHaveBeenCalledWith(400);
    const body = res.json.mock.calls[0][0];
    expect(body.error.message).toContain('field is required');
  });

  it('should handle non-Error thrown values (branch coverage)', () => {
    const res = mockResponse();
    filter.catch('plain string error', mockHost(res));
    expect(res.status).toHaveBeenCalledWith(HttpStatus.INTERNAL_SERVER_ERROR);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      error: expect.objectContaining({ code: 'INTERNAL_ERROR' }),
    }));
  });

  it('should map unknown errors to 500', () => {
    const res = mockResponse();
    filter.catch(new Error('Something exploded'), mockHost(res));
    expect(res.status).toHaveBeenCalledWith(HttpStatus.INTERNAL_SERVER_ERROR);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      error: expect.objectContaining({ code: 'INTERNAL_ERROR' }),
    }));
  });

  it('should include path and timestamp in error response', () => {
    const res = mockResponse();
    filter.catch(new NotFoundException('Doctor', 'id-1'), mockHost(res));
    const body = res.json.mock.calls[0][0];
    expect(body.path).toBe('/test-path');
    expect(body.timestamp).toBeDefined();
  });
});
