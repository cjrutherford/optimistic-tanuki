import { TestBed } from '@angular/core/testing';
import {
  HttpClientTestingModule,
  HttpTestingController,
} from '@angular/common/http/testing';
import { NotificationService } from './notification.service';
import { Notification } from './notification.model';

describe('NotificationService', () => {
  let service: NotificationService;
  let httpMock: HttpTestingController;

  const mockNotification: Notification = {
    id: '1',
    recipientId: 'user1',
    type: 'like',
    title: 'New Like',
    body: 'User liked your post',
    senderId: 'user2',
    senderName: 'John Doe',
    resourceType: 'post',
    resourceId: 'post1',
    isRead: false,
    actionUrl: '/feed/post/post1',
    createdAt: new Date(),
  };

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [NotificationService],
    });
    service = TestBed.inject(NotificationService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should have empty notifications initially', () => {
    expect(service.notifications()).toEqual([]);
  });

  it('should have zero unread count initially', () => {
    expect(service.unreadCount()).toBe(0);
  });

  describe('loadNotifications', () => {
    it('should load notifications and update signals', () => {
      const notifications = [
        mockNotification,
        { ...mockNotification, id: '2', isRead: true },
      ];

      service.loadNotifications('user1');

      const req = httpMock.expectOne('/api/notifications/user1');
      req.flush(notifications);

      expect(service.notifications()).toEqual(notifications);
      expect(service.unreadCount()).toBe(1);
    });

    it('should handle error gracefully', () => {
      const consoleErrorSpy = jest
        .spyOn(console, 'error')
        .mockImplementation(() => undefined);

      service.loadNotifications('user1');

      const req = httpMock.expectOne('/api/notifications/user1');
      req.flush('Error', { status: 500, statusText: 'Server Error' });

      expect(service.notifications()).toEqual([]);
      expect(consoleErrorSpy).toHaveBeenCalledWith(
        'Failed to load notifications:',
        expect.objectContaining({ status: 500 })
      );
      consoleErrorSpy.mockRestore();
    });

    it('should replace previous profile notifications when switching profiles', () => {
      service.notifications.set([
        { ...mockNotification, recipientId: 'user0' },
      ]);
      service.unreadCount.set(4);

      service.loadNotifications('user2');

      const req = httpMock.expectOne('/api/notifications/user2');
      req.flush([
        { ...mockNotification, id: '2', recipientId: 'user2', isRead: false },
      ]);

      expect(service.notifications()).toEqual([
        { ...mockNotification, id: '2', recipientId: 'user2', isRead: false },
      ]);
      expect(service.unreadCount()).toBe(1);
    });
  });

  describe('getNotifications', () => {
    it('should return observable of notifications', () => {
      const notifications = [mockNotification];

      service.getNotifications('user1').subscribe((result) => {
        expect(result).toEqual(notifications);
      });

      const req = httpMock.expectOne('/api/notifications/user1');
      req.flush(notifications);
    });
  });

  describe('getUnreadCount', () => {
    it('should return observable of unread count', () => {
      service.getUnreadCount('user1').subscribe((result) => {
        expect(result).toEqual({ count: 5 });
      });

      const req = httpMock.expectOne('/api/notifications/user1/unread-count');
      req.flush({ count: 5 });
    });
  });

  describe('markAsRead', () => {
    it('should update notification to read and decrement count', () => {
      service.notifications.set([mockNotification]);
      service.unreadCount.set(1);

      service.markAsRead('1').subscribe();

      const req = httpMock.expectOne('/api/notifications/1/read');
      req.flush({});

      expect(service.notifications()[0].isRead).toBe(true);
      expect(service.unreadCount()).toBe(0);
    });

    it('should not decrement count below zero', () => {
      service.notifications.set([{ ...mockNotification, isRead: true }]);
      service.unreadCount.set(0);

      service.markAsRead('1').subscribe();

      const req = httpMock.expectOne('/api/notifications/1/read');
      req.flush({});

      expect(service.unreadCount()).toBe(0);
    });
  });

  describe('markAllAsRead', () => {
    it('should mark all notifications as read and reset count', () => {
      service.notifications.set([
        mockNotification,
        { ...mockNotification, id: '2' },
      ]);
      service.unreadCount.set(2);

      service.markAllAsRead('user1').subscribe();

      const req = httpMock.expectOne('/api/notifications/user1/read-all');
      req.flush({});

      expect(service.notifications().every((n) => n.isRead)).toBe(true);
      expect(service.unreadCount()).toBe(0);
    });
  });

  describe('deleteNotification', () => {
    it('should remove notification from list and decrement count if unread', () => {
      service.notifications.set([
        mockNotification,
        { ...mockNotification, id: '2' },
      ]);
      service.unreadCount.set(1);

      service.deleteNotification('1').subscribe();

      const req = httpMock.expectOne('/api/notifications/1');
      req.flush({});

      expect(service.notifications().length).toBe(1);
      expect(service.notifications()[0].id).toBe('2');
      expect(service.unreadCount()).toBe(0);
    });

    it('should not decrement count if notification was already read', () => {
      service.notifications.set([{ ...mockNotification, isRead: true }]);
      service.unreadCount.set(0);

      service.deleteNotification('1').subscribe();

      const req = httpMock.expectOne('/api/notifications/1');
      req.flush({});

      expect(service.unreadCount()).toBe(0);
    });
  });

  describe('createNotification', () => {
    it('should post notification data', () => {
      const newNotification: Partial<Notification> = {
        recipientId: 'user1',
        type: 'comment',
        title: 'New Comment',
        body: 'User commented on your post',
      };

      service.createNotification(newNotification as any).subscribe((result) => {
        expect(result).toEqual(mockNotification);
      });

      const req = httpMock.expectOne('/api/notifications');
      req.flush(mockNotification);
    });
  });

  describe('newNotification$', () => {
    it('should emit new notification', (done) => {
      service.newNotification$.subscribe((notification) => {
        expect(notification).toEqual(mockNotification);
        done();
      });

      service['notificationSubject'].next(mockNotification);
    });
  });

  it('refreshes the active inbox, ignores foreign rows and stops on logout', () => {
    jest.useFakeTimers();
    try {
      const emitted = jest.fn();
      service.newNotification$.subscribe(emitted);
      service.loadNotifications('user1');
      httpMock.expectOne('/api/notifications/user1').flush([]);
      jest.advanceTimersByTime(30000);
      httpMock
        .expectOne('/api/notifications/user1')
        .flush([
          mockNotification,
          { ...mockNotification, id: '2', recipientId: 'user2' },
        ]);
      expect(service.notifications()).toEqual([mockNotification]);
      expect(emitted).toHaveBeenCalledTimes(1);
      window.dispatchEvent(new Event('ot:session-reset'));
      jest.advanceTimersByTime(30000);
      httpMock.expectNone('/api/notifications/user1');
    } finally {
      jest.useRealTimers();
    }
  });
  it('clears cached notifications and cancels pending loads at a session boundary', () => {
    service.loadNotifications('user1');
    const pending = httpMock.expectOne('/api/notifications/user1');
    window.dispatchEvent(new Event('ot:session-reset'));
    expect(pending.cancelled).toBe(true);
    expect(service.notifications()).toEqual([]);
    expect(service.unreadCount()).toBe(0);

    expect(service.notifications()).toEqual([]);
  });

  it('ignores a previous account mutation reply after reset', () => {
    service.notifications.set([mockNotification]);
    service.unreadCount.set(1);
    service.markAsRead('1').subscribe();
    const pending = httpMock.expectOne('/api/notifications/1/read');
    window.dispatchEvent(new Event('ot:session-reset'));
    service.notifications.set([{ ...mockNotification, id: 'other' }]);
    service.unreadCount.set(1);
    pending.flush({});
    expect(service.unreadCount()).toBe(1);
    expect(service.notifications()[0].isRead).toBe(false);
  });
});
