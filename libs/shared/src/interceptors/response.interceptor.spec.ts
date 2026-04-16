import { ResponseInterceptor } from './response.interceptor';
import { ExecutionContext, CallHandler } from '@nestjs/common';
import { of } from 'rxjs';

const mockContext = () => ({} as ExecutionContext);
const mockHandler = (data: any): CallHandler => ({ handle: () => of(data) });

describe('ResponseInterceptor', () => {
  let interceptor: ResponseInterceptor<any>;

  beforeEach(() => { interceptor = new ResponseInterceptor(); });

  it('should wrap data in ApiSuccessResponse shape', (done) => {
    const result$ = interceptor.intercept(mockContext(), mockHandler({ id: '1', name: 'Test' }));
    result$.subscribe((result) => {
      expect(result.success).toBe(true);
      expect(result.data).toEqual({ id: '1', name: 'Test' });
      expect(result.timestamp).toBeDefined();
      done();
    });
  });

  it('should wrap null data correctly', (done) => {
    const result$ = interceptor.intercept(mockContext(), mockHandler(null));
    result$.subscribe((result) => {
      expect(result.success).toBe(true);
      expect(result.data).toBeNull();
      done();
    });
  });

  it('should wrap array data correctly', (done) => {
    const result$ = interceptor.intercept(mockContext(), mockHandler([1, 2, 3]));
    result$.subscribe((result) => {
      expect(result.success).toBe(true);
      expect(result.data).toEqual([1, 2, 3]);
      done();
    });
  });

  it('should include ISO timestamp', (done) => {
    const before = new Date().toISOString();
    const result$ = interceptor.intercept(mockContext(), mockHandler({}));
    result$.subscribe((result) => {
      expect(new Date(result.timestamp).getTime()).toBeGreaterThanOrEqual(new Date(before).getTime());
      done();
    });
  });
});
