import { CheckoutService } from '../../services/checkout.service';
import {
  ButtonComponent,
  StateMessageComponent,
} from '@optimistic-tanuki/common-ui';
import { TextInputComponent } from '@optimistic-tanuki/form-ui';
import { Component, OnInit, PLATFORM_ID, inject } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  StoreService,
  Resource,
  CreateAppointmentRequest,
  Appointment,
} from '../../services/store.service';

@Component({
  selector: 'app-bookings',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ButtonComponent,
    StateMessageComponent,
    TextInputComponent,
  ],
  templateUrl: './bookings.component.html',
  styleUrls: ['./bookings.component.scss'],
})
export class BookingsComponent implements OnInit {
  readonly checkout = inject(CheckoutService);
  private readonly platformId = inject(PLATFORM_ID);
  resources: Resource[] = [];
  userAppointments: Appointment[] = [];
  selectedResource: Resource | null = null;
  loading = false;
  error: string | null = null;
  successMessage: string | null = null;

  // Filter
  selectedType = 'all';
  resourceTypes = ['all', 'room', 'equipment', 'vehicle', 'other'];

  // Booking form
  bookingForm: CreateAppointmentRequest = {
    userId: 'me',
    resourceId: '',
    title: '',
    description: '',
    startTime: new Date(),
    endTime: new Date(),
    isFreeConsultation: false,
    notes: '',
  };

  showBookingModal = false;
  showMyBookings = false;

  constructor(private storeService: StoreService) {}

  ngOnInit(): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    this.loadResources();
    this.loadUserAppointments();
  }

  loadResources(): void {
    this.loading = true;
    this.error = null;

    this.storeService.getResources().subscribe({
      next: (resources) => {
        this.resources = resources;
        this.loading = false;
      },
      error: (err) => {
        this.error = 'Failed to load resources';
        this.loading = false;
        console.error(err);
      },
    });
  }

  loadUserAppointments(): void {
    this.storeService.getUserAppointments('me').subscribe({
      next: (appointments) => {
        this.userAppointments = appointments;
      },
      error: (err) => {
        console.error('Failed to load appointments:', err);
      },
    });
  }

  get filteredResources(): Resource[] {
    if (this.selectedType === 'all') {
      return this.resources;
    }
    return this.resources.filter((r) => r.type === this.selectedType);
  }

  openBookingModal(resource: Resource): void {
    this.selectedResource = resource;
    this.bookingForm = {
      userId: 'me',
      resourceId: resource.id,
      title: '',
      description: '',
      startTime: new Date(),
      endTime: new Date(),
      isFreeConsultation: false,
      notes: '',
    };
    this.showBookingModal = true;
    this.error = null;
    this.successMessage = null;
  }

  closeBookingModal(): void {
    this.showBookingModal = false;
    this.selectedResource = null;
  }

  submitBooking(): void {
    const resource = this.selectedResource;
    if (!resource || !this.checkout.enabled()) return;
    const start = new Date(this.bookingForm.startTime),
      end = new Date(this.bookingForm.endTime);
    const duration = end.getTime() - start.getTime();
    const amountCents = Math.round(
      (Math.round(Number(resource.hourlyRate) * 100) * duration) / 3600000
    );
    if (
      !this.bookingForm.title.trim() ||
      !(start.getTime() > Date.now() + 45 * 60000) ||
      !(duration > 0 && duration < 86400000) ||
      !(amountCents >= 50)
    ) {
      this.error =
        'Enter a title and a valid time at least 45 minutes from now. The minimum charge is $0.50.';
      return;
    }
    this.checkout.review({
      kind: 'booking',
      title: this.bookingForm.title,
      resourceId: resource.id,
      startTime: start.toISOString(),
      endTime: end.toISOString(),
      amountCents,
    });
  }

  toggleMyBookings(): void {
    this.showMyBookings = !this.showMyBookings;
  }

  cancelAppointment(appointment: Appointment): void {
    if (!appointment.id) return;
    if (!confirm('Are you sure you want to cancel this booking?')) return;

    this.loading = true;
    this.error = null;

    this.storeService.cancelAppointment(appointment.id).subscribe({
      next: () => {
        this.successMessage = 'Booking cancelled successfully.';
        this.loading = false;
        this.loadUserAppointments();
        setTimeout(() => {
          this.successMessage = null;
        }, 3000);
      },
      error: (err) => {
        this.error = 'Failed to cancel booking.';
        this.loading = false;
        console.error(err);
      },
    });
  }

  formatDate(date: Date): string {
    return new Date(date).toLocaleString();
  }

  calculateDuration(appointment: Appointment): string {
    const start = new Date(appointment.startTime);
    const end = new Date(appointment.endTime);
    const durationMs = end.getTime() - start.getTime();
    const hours = Math.floor(durationMs / (1000 * 60 * 60));
    const minutes = Math.floor((durationMs % (1000 * 60 * 60)) / (1000 * 60));
    return `${hours}h ${minutes}m`;
  }

  getStatusClass(status?: string): string {
    const statusMap: { [key: string]: string } = {
      pending: 'status-pending',
      approved: 'status-approved',
      denied: 'status-denied',
      cancelled: 'status-cancelled',
      completed: 'status-completed',
    };
    return status ? statusMap[status] || '' : '';
  }
}
