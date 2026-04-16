import {
  Body, Controller, Delete, Get, HttpCode, HttpStatus,
  Param, ParseUUIDPipe, Patch, Post, Query, UseGuards,
} from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import { CreatePatientDto } from './dto/create-patient.dto';
import { UpdatePatientDto } from './dto/update-patient.dto';
import { CreatePatientCommand } from '../../application/commands/create-patient.command';
import { UpdatePatientCommand } from '../../application/commands/update-patient.command';
import { DeletePatientCommand } from '../../application/commands/delete-patient.command';
import { GetPatientByIdQuery, GetPatientByIdNumberQuery, ListPatientsQuery } from '../../application/queries/get-patient.query';
import { JwtAuthGuard } from '../../../shared/guards/jwt-auth.guard';
import { RolesGuard } from '../../../shared/guards/roles.guard';
import { Roles, UserRole } from '@app/shared/decorators/roles.decorator';

@ApiTags('Patients')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('patients')
export class PatientsController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @Roles(UserRole.ADMIN, UserRole.RECEPTIONIST)
  @ApiOperation({ summary: 'Create patient (idempotent by idNumber)' })
  @ApiResponse({ status: 201, description: 'Patient created or returned if already exists' })
  @ApiResponse({ status: 409, description: 'Email already registered to another patient' })
  create(@Body() dto: CreatePatientDto) {
    return this.commandBus.execute(
      new CreatePatientCommand(dto.idNumber, dto.firstName, dto.lastName, dto.email, dto.phone, dto.address, dto.city),
    );
  }

  @Get()
  @ApiOperation({ summary: 'List all patients (paginated)' })
  @ApiQuery({ name: 'page', required: false, type: Number, example: 1 })
  @ApiQuery({ name: 'limit', required: false, type: Number, example: 10 })
  findAll(@Query('page') page = 1, @Query('limit') limit = 10) {
    return this.queryBus.execute(new ListPatientsQuery(+page, +limit));
  }

  @Get('by-id-number/:idNumber')
  @ApiOperation({ summary: 'Find patient by national ID number' })
  @ApiResponse({ status: 404, description: 'Patient not found' })
  findByIdNumber(@Param('idNumber') idNumber: string) {
    return this.queryBus.execute(new GetPatientByIdNumberQuery(idNumber));
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get patient by UUID' })
  @ApiResponse({ status: 404, description: 'Patient not found' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.queryBus.execute(new GetPatientByIdQuery(id));
  }

  @Patch(':id')
  @Roles(UserRole.ADMIN, UserRole.RECEPTIONIST)
  @ApiOperation({ summary: 'Update patient data' })
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdatePatientDto) {
    return this.commandBus.execute(
      new UpdatePatientCommand(id, dto.firstName, dto.lastName, dto.email, dto.phone, dto.address, dto.city),
    );
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'Delete patient (ADMIN only)' })
  @ApiResponse({ status: 204, description: 'Patient deleted' })
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.commandBus.execute(new DeletePatientCommand(id));
  }
}
