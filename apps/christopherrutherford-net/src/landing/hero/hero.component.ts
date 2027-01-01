import { Component } from '@angular/core';
import {
  BadgeComponent,
  CardComponent,
  LandingHeroComponent,
  type DiscoveryAction,
} from '@optimistic-tanuki/common-ui';

import { PROFILE } from '../profile.data';

@Component({
  selector: 'app-hero',
  imports: [LandingHeroComponent, CardComponent, BadgeComponent],
  templateUrl: './hero.component.html',
  styleUrl: './hero.component.scss',
})
export class HeroComponent {
  readonly profile = PROFILE;

  readonly resumeAction: DiscoveryAction = {
    label: 'Download résumé (PDF)',
    href: PROFILE.links.resume,
    external: true,
  };

  readonly workAction: DiscoveryAction = {
    label: 'See what I’m building',
    href: '#work',
  };

  readonly proof = [
    'TypeScript · Angular · NestJS',
    'Linux · Docker · Kubernetes',
    'Go · PostgreSQL · SQLite',
    'Electron · Capacitor · Native integration',
  ];
}
