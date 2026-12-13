import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ButtonComponent } from '@optimistic-tanuki/common-ui';
@Component({
  selector: 'app-landing-page',
  imports: [CommonModule, RouterLink, ButtonComponent],
  template: `
    <section>
      <div>
        <h1>What would you like to promote?</h1>
        <p>
          Describe your business once. Create a web page, email, social post or
          flyer, then edit and download your drafts.
        </p>
        <otui-button
          tone="neutral"
          [useGradient]="false"
          routerLink="/offers/new"
          >Create a campaign</otui-button
        >
        <a routerLink="/offers">Open saved campaigns</a>
      </div>
      <figure>
        <figcaption>Sample flyer · Pine Street Bikes</figcaption>
        <h2>Back on two wheels today.</h2>
        <p>Same-day bicycle repairs in Tifton. Walk in until 5 pm.</p>
        <strong>Call 555-0142 to book a repair</strong>
      </figure>
    </section>
  `,
  styles: [
    `
      section {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(min(100%, 22rem), 1fr));
        align-items: center;
        gap: clamp(2rem, 6vw, 6rem);
        padding: clamp(1rem, 5vw, 5rem) 0;
      }
      h1,
      h2 {
        font-size: clamp(2rem, 4vw, 3.6rem);
        line-height: 1.05;
        letter-spacing: -0.035em;
        margin: 0.5em 0;
      }
      p {
        font-size: 1.1rem;
        line-height: 1.6;
        max-width: 45ch;
      }
      a {
        display: block;
        margin-top: 1.25rem;
      }
      figure {
        margin: 0;
        background: #d8f4e6;
        color: #112f2d;
        padding: clamp(1.4rem, 4vw, 4rem);
        border-top: 8px solid #169472;
      }
      figcaption {
        font-weight: 700;
        letter-spacing: 0.09em;
        text-transform: uppercase;
        font-size: 0.8rem;
      }
    `,
  ],
})
export class LandingPageComponent {}
