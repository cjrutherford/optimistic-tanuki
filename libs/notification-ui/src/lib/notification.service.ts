import { DestroyRef, Injectable, signal, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, Subject, Subscription } from 'rxjs';
import { tap } from 'rxjs/operators';

import { Notification, CreateNotificationDto } from './notification.model';

@Injectable({
  providedIn: 'root',
})
export class NotificationService {
  private http = inject(HttpClient);
  private baseUrl = '/api/notifications';
  private refreshTimer?: ReturnType<typeof setInterval>;
  private activeProfileId: string | null = null;
  private generation = 0;
  private loadSubscription?: Subscription;

  notifications = signal<Notification[]>([]);
  unreadCount = signal<number>(0);

  private notificationSubject = new Subject<Notification>();
  newNotification$ = this.notificationSubject.asObservable();

  constructor() {
    if (typeof window !== 'undefined') {
      const reset = () => {
        this.generation++;
        this.loadSubscription?.unsubscribe();
        this.activeProfileId = null;
        this.notifications.set([]);
        this.unreadCount.set(0);
        clearInterval(this.refreshTimer);
        this.refreshTimer = undefined;
      };
      window.addEventListener('ot:session-reset', reset);
      document.addEventListener('visibilitychange', this.refresh);
      inject(DestroyRef).onDestroy(() => {
        window.removeEventListener('ot:session-reset', reset);
        document.removeEventListener('visibilitychange', this.refresh);
        reset();
      });
    }
  }

  // Use the authenticated same-origin endpoint. Background tabs catch up
  // on visibility changes without running concurrent refresh requests.
  private readonly refresh = () => {
    if (
      document.hidden ||
      !this.activeProfileId ||
      !this.refreshTimer ||
      this.loadSubscription?.closed === false
    )
      return;
    this.fetchNotifications(this.activeProfileId, true);
  };

  loadNotifications(profileId: string): void {
    if (profileId !== this.activeProfileId) {
      this.generation++;
      this.notifications.set([]);
      this.unreadCount.set(0);
    }
    this.loadSubscription?.unsubscribe();
    this.activeProfileId = profileId;
    this.fetchNotifications(profileId, false);
    if (typeof window !== 'undefined' && !this.refreshTimer) {
      this.refreshTimer = setInterval(this.refresh, 30000);
    }
  }

  private fetchNotifications(profileId: string, refresh: boolean): void {
    const generation = this.generation;
    this.loadSubscription = this.http
      .get<Notification[]>(`${this.baseUrl}/${profileId}`)
      .subscribe({
        next: (rows) => {
          if (
            generation !== this.generation ||
            profileId !== this.activeProfileId
          )
            return;
          const previous = new Set(this.notifications().map((n) => n.id));
          const notifications = rows.filter((n) => n.recipientId === profileId);
          this.notifications.set(notifications);
          this.unreadCount.set(notifications.filter((n) => !n.isRead).length);
          if (refresh)
            for (const notification of notifications) {
              if (!notification.isRead && !previous.has(notification.id))
                this.notificationSubject.next(notification);
            }
        },
        error: (err) => console.error('Failed to load notifications:', err),
      });
  }

  getNotifications(profileId: string): Observable<Notification[]> {
    this.activeProfileId = profileId;
    return this.http.get<Notification[]>(`${this.baseUrl}/${profileId}`);
  }

  getUnreadCount(profileId: string): Observable<{ count: number }> {
    return this.http.get<{ count: number }>(
      `${this.baseUrl}/${profileId}/unread-count`
    );
  }

  markAsRead(notificationId: string): Observable<void> {
    const generation = this.generation;
    return this.http
      .put<void>(`${this.baseUrl}/${notificationId}/read`, {})
      .pipe(
        tap(() => {
          if (generation !== this.generation) return;
          this.loadSubscription?.unsubscribe();
          this.notifications.update((list) =>
            list.map((n) =>
              n.id === notificationId ? { ...n, isRead: true } : n
            )
          );
          this.unreadCount.update((count) => Math.max(0, count - 1));
        })
      );
  }

  markAllAsRead(profileId: string): Observable<void> {
    const generation = this.generation;
    this.activeProfileId = profileId;
    return this.http
      .put<void>(`${this.baseUrl}/${profileId}/read-all`, {})
      .pipe(
        tap(() => {
          if (generation !== this.generation) return;
          this.loadSubscription?.unsubscribe();
          this.notifications.update((list) =>
            list.map((n) => ({ ...n, isRead: true }))
          );
          this.unreadCount.set(0);
        })
      );
  }

  deleteNotification(notificationId: string): Observable<void> {
    const generation = this.generation;
    return this.http.delete<void>(`${this.baseUrl}/${notificationId}`).pipe(
      tap(() => {
        if (generation !== this.generation) return;
        this.loadSubscription?.unsubscribe();
        const currentNotifications = this.notifications();
        const notification = currentNotifications.find(
          (n) => n.id === notificationId
        );
        this.notifications.update((list) =>
          list.filter((n) => n.id !== notificationId)
        );
        if (notification && !notification.isRead) {
          this.unreadCount.update((count) => Math.max(0, count - 1));
        }
      })
    );
  }

  createNotification(data: CreateNotificationDto): Observable<Notification> {
    return this.http.post<Notification>(this.baseUrl, data);
  }
}
