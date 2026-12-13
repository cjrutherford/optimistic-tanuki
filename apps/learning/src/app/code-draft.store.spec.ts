import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { CodeDraftStore } from './code-draft.store';

describe('CodeDraftStore', () => {
  describe('in the browser', () => {
    let store: CodeDraftStore;

    beforeEach(() => {
      localStorage.clear();
      TestBed.configureTestingModule({
        providers: [{ provide: PLATFORM_ID, useValue: 'browser' }],
      });
      store = TestBed.inject(CodeDraftStore);
    });

    it('has no draft for an exercise nobody has touched', () => {
      expect(store.read('go-b-01', 'owner', 'course')).toBeNull();
    });

    it('reads back what it wrote', () => {
      store.write('go-b-01', 'package main', 'owner', 'course');
      expect(store.read('go-b-01', 'owner', 'course')).toBe('package main');
    });

    it('keeps drafts for different exercises apart', () => {
      store.write('go-b-01', 'first', 'owner', 'course');
      store.write('go-b-02', 'second', 'owner', 'course');

      expect(store.read('go-b-01', 'owner', 'course')).toBe('first');
      expect(store.read('go-b-02', 'owner', 'course')).toBe('second');
    });

    it('namespaces its keys so it cannot collide with other apps', () => {
      store.write('go-b-01', 'x', 'owner', 'course');
      const keys = Object.keys(localStorage);

      expect(keys).toHaveLength(1);
      expect(keys[0]).toContain('learning:');
    });

    it('never adopts unowned work or crosses profiles or courses', () => {
      localStorage.setItem('learning:challenge-code:e', 'legacy');
      expect(store.read('e', 'owner', 'course')).toBeNull();
      store.write('e', 'private', 'owner', 'course');
      expect(store.read('e', 'other', 'course')).toBeNull();
      expect(store.read('e', 'owner', 'other')).toBeNull();
      expect(store.read('e')).toBeNull();
      store.clear('e', undefined, 'course');
      expect(store.read('e', 'owner', 'course')).toBe('private');
      expect(localStorage.getItem('learning:challenge-code:e')).toBe('legacy');
    });

    it('forgets a draft on clear', () => {
      store.write('go-b-01', 'x', 'owner', 'course');
      store.clear('go-b-01', 'owner', 'course');

      expect(store.read('go-b-01', 'owner', 'course')).toBeNull();
    });

    // Private browsing and blocked storage both throw on access. Losing a
    // draft is acceptable; breaking the lesson is not.
    it('survives storage that throws', () => {
      const boom = () => {
        throw new Error('blocked');
      };
      jest.spyOn(Storage.prototype, 'getItem').mockImplementation(boom);
      jest.spyOn(Storage.prototype, 'setItem').mockImplementation(boom);
      jest.spyOn(Storage.prototype, 'removeItem').mockImplementation(boom);

      expect(() =>
        store.write('go-b-01', 'x', 'owner', 'course')
      ).not.toThrow();
      expect(store.read('go-b-01', 'owner', 'course')).toBeNull();
      expect(() => store.clear('go-b-01', 'owner', 'course')).not.toThrow();

      jest.restoreAllMocks();
    });
  });

  describe('on the server', () => {
    let store: CodeDraftStore;

    beforeEach(() => {
      TestBed.configureTestingModule({
        providers: [{ provide: PLATFORM_ID, useValue: 'server' }],
      });
      store = TestBed.inject(CodeDraftStore);
    });

    it('reads nothing and writes nothing', () => {
      const setItem = jest.spyOn(Storage.prototype, 'setItem');

      store.write('go-b-01', 'package main', 'owner', 'course');

      expect(store.read('go-b-01', 'owner', 'course')).toBeNull();
      expect(setItem).not.toHaveBeenCalled();

      jest.restoreAllMocks();
    });
  });
});
