import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import {
  CardComponent,
  ButtonComponent,
  StateMessageComponent,
} from '@optimistic-tanuki/common-ui';
import { ProjectNexusApiService } from '../../services/project-nexus-api.service';

@Component({
  selector: 'nexus-portal-page',
  standalone: true,
  imports: [
    CommonModule,
    RouterModule,
    CardComponent,
    ButtonComponent,
    StateMessageComponent,
  ],
  template: ` <section>
    <p>Construction operations</p>
    <h1 class="page-title">Project Nexus</h1>
    <otui-state-message *ngIf="message" [headline]="message" />
    <otui-card *ngFor="let job of projects">
      <h2>{{ job.name }}</h2>
      <nav [attr.aria-label]="job.name">
        <otui-button
          *ngFor="let link of links"
          [routerLink]="['/projects', job.id, link.path]"
          >{{ link.label }}</otui-button
        >
      </nav>
    </otui-card>
  </section>`,
  styles: [
    `
      section {
        max-width: 66rem;
        margin: auto;
        padding: clamp(1rem, 5vw, 4rem);
        overflow-wrap: anywhere;
      }
      h1 {
        font-size: clamp(2rem, 5vw, 3.5rem);
        margin-top: 0.25rem;
      }
      nav {
        display: flex;
        gap: 0.75rem;
        flex-wrap: wrap;
      }
      otui-card {
        display: block;
        margin-bottom: 1.25rem;
      }
    `,
  ],
})
export class PortalPageComponent implements OnInit {
  projects: { id: string; name: string }[] = [];
  message = 'Loading your projects…';
  links = [
    { path: 'milestones', label: 'Schedule and history' },
    { path: 'drawings', label: 'Drawings' },
    { path: 'photos', label: 'Inspection photos' },
    { path: 'change-orders', label: 'Change orders' },
  ];
  constructor(private api: ProjectNexusApiService) {}
  ngOnInit() {
    this.api.projects().subscribe({
      next: (jobs) => {
        this.projects = jobs;
        this.message = jobs.length
          ? ''
          : 'No projects assigned. Ask the project owner for access.';
      },
      error: () =>
        (this.message =
          'Projects unavailable. Check your sign-in and connection.'),
    });
  }
}
