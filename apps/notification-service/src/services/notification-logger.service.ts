import { Injectable, Logger } from '@nestjs/common';

export interface NotificationRecord {
  type: string;
  channel: string;
  recipient: string;
  subject: string;
  body: string;
  metadata?: Record<string, unknown>;
}

/**
 * Simulates notification delivery by emitting structured log entries.
 *
 * In production this would be replaced by (or delegate to):
 *   - AWS SES for emails
 *   - Twilio / AWS SNS for SMS
 *   - Firebase for push notifications
 */
@Injectable()
export class NotificationLogger {
  private readonly logger = new Logger('Notification');

  log(record: NotificationRecord): void {
    this.logger.log({
      message: `[${record.type}] Sending ${record.channel} to ${record.recipient}`,
      subject: record.subject,
      ...record.metadata,
    });
  }
}
