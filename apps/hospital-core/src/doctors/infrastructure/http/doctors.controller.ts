import {
  Body, Controller, Delete, Get, HttpCode, HttpStatus,
  Param, ParseUUIDPipe, Patch, Post, Query, UseGuards,
} from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import { CreateDoctorDto } from './dto/create-doctor.dto';
import { UpdateDoctorDto } from './dto/update-doctor.dto';
import { CreateDoctorCommand } from '../../application/commands/create-doctor.command';
import { UpdateDoctorCommand } from '../../application/commands/update-doctor.command';
import { DeleteDoctorCommand } from '../../application/commands/delete-doctor.command';
import {
  GetDoctorByIdQuery, GetDoctorByIdNumberQuery,
  ListDoctorsQuery, GetAvailableDoctorsQuery,
} from '../../application/queries/get-doctor.query';
import { JwtAuthGuard } from '../../../shared/guards/jwt-auth.guard';
import { RolesGuard } from '../../../shared/guards/roles.guard';
import { Roles, UserRole } from '@app/shared/decorators/roles.decorator';

@ApiTags('Doctors')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('doctors')
export class DoctorsController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'Register a new doctor (ADMIN only, idempotent by idNumber)' })
  @ApiResponse({ status: 409, description: 'Email or license number already registered' })
  create(@Body() dto: CreateDoctorDto) {
    return this.commandBus.execute(
      new CreateDoctorCommand(
        dto.idNumber, dto.firstName, dto.lastName, dto.email,
        dto.phone, dto.address, dto.city, dto.licenseNumber, new Date(dto.hireDate),
      ),
    );
  }

  @Get()
  @ApiOperation({ summary: 'List all doctors (paginated)' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  findAll(@Query('page') page = 1, @Query('limit') limit = 10) {
    return this.queryBus.execute(new ListDoctorsQuery(+page, +limit));
  }

  @Get('available')
  @ApiOperation({ summary: 'Get available doctors for a specific date' })
  @ApiQuery({ name: 'date', required: true, example: '2026-05-01', description: 'Date in YYYY-MM-DD format' })
  getAvailable(@Query('date') date: string) {
    return this.queryBus.execute(new GetAvailableDoctorsQuery(new Date(date)));
  }

  @Get('by-id-number/:idNumber')
  @ApiOperation({ summary: 'Find doctor by national ID number' })
  @ApiResponse({ status: 404, description: 'Doctor not found' })
  findByIdNumber(@Param('idNumber') idNumber: string) {
    return this.queryBus.execute(new GetDoctorByIdNumberQuery(idNumber));
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get doctor by UUID' })
  @ApiResponse({ status: 404, description: 'Doctor not found' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.queryBus.execute(new GetDoctorByIdQuery(id));
  }

  @Patch(':id')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'Update doctor data (ADMIN only)' })
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateDoctorDto) {
    return this.commandBus.execute(
      new UpdateDoctorCommand(id, dto.firstName, dto.lastName, dto.email, dto.phone, dto.address, dto.city, dto.licenseNumber),
    );
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'Delete doctor (ADMIN only)' })
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.commandBus.execute(new DeleteDoctorCommand(id));
  }
}
