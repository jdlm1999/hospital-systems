export interface IAppointmentRequestQueue {
  enqueue(requestId: string): Promise<void>;
}

export const APPOINTMENT_REQUEST_QUEUE = Symbol('IAppointmentRequestQueue');
