import { Component, Input, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';
import { CardComponent, ButtonComponent } from '@optimistic-tanuki/common-ui';
import { ForumPostDto, PosterDto } from '../models';
import { PosterProfileComponent } from '../poster-profile/poster-profile.component';
import { isPlainText } from './is-plain-text';

@Component({
  selector: 'lib-forum-post',
  standalone: true,
  imports: [
    CommonModule,
    CardComponent,
    ButtonComponent,
    PosterProfileComponent,
  ],
  templateUrl: './post.component.html',
  styleUrls: ['./post.component.scss'],
})
export class ForumPostComponent {
  @Input() post!: ForumPostDto;
  /**
   * Resolved author profile. `undefined` while loading or for legacy posts;
   * the byline then falls back to "Unknown member".
   */
  @Input() author?: { displayName?: string; avatarUrl?: string } | null;
  @Input() canEdit = false;
  @Input() canDelete = false;
  @Output() editClicked = new EventEmitter<ForumPostDto>();
  @Output() deleteClicked = new EventEmitter<ForumPostDto>();

  readonly isPlainText = isPlainText;

  get poster(): PosterDto {
    return {
      id: this.post.profileId,
      displayName: this.author?.displayName || 'Unknown member',
      avatarUrl: this.author?.avatarUrl,
    };
  }

  onEdit() {
    this.editClicked.emit(this.post);
  }

  onDelete() {
    this.deleteClicked.emit(this.post);
  }
}
