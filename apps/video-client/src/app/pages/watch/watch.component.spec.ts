import { AuthStateService } from '../../state/auth-state.service';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, ParamMap } from '@angular/router';
import { Subject } from 'rxjs';
import { VideoDto } from '@optimistic-tanuki/ui-models';
import { VideoService } from '../../services/video.service';
import { WatchComponent } from './watch.component';

describe('WatchComponent playback state', () => {
  function setup() {
    const params = new Subject<ParamMap>();
    const responses = new Map<string, Subject<VideoDto>>();
    const views = new Subject<void>();
    const incrementViewCount = jest.fn(() => views);
    const service = {
      getVideo(id: string) {
        const response = new Subject<VideoDto>();
        responses.set(id, response);
        return response;
      },
      incrementViewCount,
    };
    TestBed.configureTestingModule({
      imports: [WatchComponent],
      providers: [
        {
          provide: AuthStateService,
          useValue: { getDecodedTokenValue: () => null },
        },
        { provide: ActivatedRoute, useValue: { paramMap: params } },
        { provide: VideoService, useValue: service },
      ],
    }).overrideComponent(WatchComponent, {
      set: { template: '', imports: [] },
    });
    const fixture = TestBed.createComponent(WatchComponent);
    fixture.detectChanges();
    const navigate = (id: string) => {
      params.next(convertToParamMap({ id }));
      return responses.get(id)!;
    };
    return {
      watch: fixture.componentInstance,
      navigate,
      incrementViewCount,
      views,
    };
  }

  const ready = (id: string) =>
    ({
      id,
      playbackAssetId: 'processed',
      processingStatus: 'ready',
      viewCount: 0,
    } as VideoDto);

  it('ignores superseded responses and clears old media even if the next request fails', () => {
    const { watch, navigate } = setup();
    const slow = navigate('a');
    navigate('b').next(ready('b'));
    slow.next(ready('a'));
    expect(watch.video?.id).toBe('b');
    navigate('c').error(new Error('missing'));
    expect(watch.video).toBeNull();
    expect(watch.error).toBeTruthy();
    navigate('d').next({ ...ready('d'), playbackAssetId: ' ' });
    expect(watch.video).toBeNull();
  });

  it('deduplicates pending views and isolates late results from a different route', () => {
    const { watch, navigate, incrementViewCount, views } = setup();
    navigate('a').next(ready('a'));
    watch.onVideoPlay();
    watch.onVideoPlay();
    expect(incrementViewCount).toHaveBeenCalledTimes(1);
    navigate('b').next(ready('b'));
    views.next();
    expect(watch.video?.viewCount).toBe(0);
    watch.onVideoPlay();
    expect(incrementViewCount).toHaveBeenLastCalledWith('b');
    expect(incrementViewCount).toHaveBeenCalledTimes(2);
  });
});
