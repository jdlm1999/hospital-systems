import {
  Body, Controller, Delete, Get, HttpCode, HttpStatus,
  Param, ParseUUIDPipe, Patch, Post, Query, UseGuards,
} from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import { CreateAppointmentDto } from './dto/create-appointment.dto';
import { UpdateStatusDto } from './dto/update-status.dto';
import { AddMedicalOrderDto } from './dto/add-medical-order.dto';
import { RequestAppointmentCommand } from '../../application/commands/request-appointment.command';
import { UpdateAppointmentStatusCommand } from '../../application/commands/update-appointment-status.command';
import { AddMedicalOrderCommand } from '../../application/commands/add-medical-order.command';
import { DeleteAppointmentCommand } from '../../application/commands/delete-appointment.command';
import {
  GetAppointmentByIdQuery, ListAppointmentsQuery,
  FindAppointmentsByPatientQuery, FindAppointmentsByDateQuery, GetMedicalOrdersQuery, FindMyAppointmentsQuery,
} from '../../application/queries/get-appointment.query';
import { GetAppointmentRequestQuery } from '../../application/queries/get-appointment-request.query';
import { JwtAuthGuard } from '../../../shared/guards/jwt-auth.guard';
import { RolesGuard } from '../../../shared/guards/roles.guard';
import { Roles, UserRole } from '@app/shared/decorators/roles.decorator';
import { CurrentUser, JwtPayload } from '@app/shared/decorators/current-user.decorator';

@ApiTags('Appointments')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('appointments')
export class AppointmentsController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Post()
  @HttpCode(HttpStatus.ACCEPTED)
  @Roles(UserRole.ADMIN, UserRole.RECEPTIONIST)
  @ApiOperation({ summary: 'Request a new appointment (async — returns requestId for polling)' })
  @ApiResponse({ status: 202, description: 'Request accepted and enqueued for processing' })
  @ApiResponse({ status: 503, description: 'Queue unavailable — retry the request' })
  create(@Body() dto: CreateAppointmentDto, @CurrentUser() user: JwtPayload) {
    return this.commandBus.execute(
      new RequestAppointmentCommand(
        dto.patientIdNumber,
        dto.doctorIdNumber,
        new Date(dto.appointmentDate),
        user.sub,
        user.role,
      ),
    );
  }

  @Get('requests/:requestId')
  @ApiOperation({ summary: 'Poll appointment request status (PENDING | COMPLETED | FAILED)' })
  @ApiResponse({ status: 200, description: 'Request status' })
  @ApiResponse({ status: 404, description: 'Request not found' })
  getRequest(@Param('requestId', ParseUUIDPipe) requestId: string) {
    return this.queryBus.execute(new GetAppointmentRequestQuery(requestId));
  }

  @Get()
  @ApiOperation({ summary: 'List all appointments (paginated)' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  findAll(@Query('page') page = 1, @Query('limit') limit = 10) {
    return this.queryBus.execute(new ListAppointmentsQuery(+page, +limit));
  }

  @Get('my')
  @Roles(UserRole.DOCTOR)
  @ApiOperation({ summary: 'List appointments assigned to the authenticated doctor' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  findMyAppointments(
    @CurrentUser() user: JwtPayload,
    @Query('page') page = 1,
    @Query('limit') limit = 10,
  ) {
    return this.queryBus.execute(new FindMyAppointmentsQuery(user.email, +page, +limit));
  }

  @Get('by-patient/:idNumber')
  @ApiOperation({ summary: 'Find appointments by patient national ID number' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  findByPatient(
    @Param('idNumber') idNumber: string,
    @Query('page') page = 1,
    @Query('limit') limit = 10,
  ) {
    return this.queryBus.execute(new FindAppointmentsByPatientQuery(idNumber, +page, +limit));
  }

  @Get('by-date')
  @ApiOperation({ summary: 'Find appointments by date (YYYY-MM-DD)' })
  @ApiQuery({ name: 'date', required: true, example: '2026-05-01' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  findByDate(
    @Query('date') date: string,
    @Query('page') page = 1,
    @Query('limit') limit = 10,
  ) {
    return this.queryBus.execute(new FindAppointmentsByDateQuery(new Date(date), +page, +limit));
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get appointment by UUID' })
  @ApiResponse({ status: 404, description: 'Appointment not found' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.queryBus.execute(new GetAppointmentByIdQuery(id));
  }


  @Patch(':id/status')
  @Roles(UserRole.ADMIN, UserRole.DOCTOR)
  @ApiOperation({ summary: 'Update appointment status (DOCTOR: only own appointments)' })
  @ApiResponse({ status: 403, description: 'Only assigned doctor can update status' })
  updateStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateStatusDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.commandBus.execute(
      new UpdateAppointmentStatusCommand(id, dto.status, user.sub, user.role),
    );
  }

  @Post(':id/medical-orders')
  @HttpCode(HttpStatus.CREATED)
  @Roles(UserRole.ADMIN, UserRole.DOCTOR)
  @ApiOperation({ summary: 'Add medical order to appointment (DOCTOR: only own appointments)' })
  @ApiResponse({ status: 403, description: 'Only assigned doctor can add medical orders' })
  addMedicalOrder(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AddMedicalOrderDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.commandBus.execute(
      new AddMedicalOrderCommand(id, dto.description, new Date(dto.expiryDate), dto.specialty, user.sub, user.role),
    );
  }

  @Get(':id/medical-orders')
  @ApiOperation({ summary: 'List medical orders for an appointment' })
  getMedicalOrders(@Param('id', ParseUUIDPipe) id: string) {
    return this.queryBus.execute(new GetMedicalOrdersQuery(id));
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'Delete appointment (ADMIN only)' })
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.commandBus.execute(new DeleteAppointmentCommand(id));
  }
}
