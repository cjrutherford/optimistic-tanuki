import type { CampaignConcept, GenerationRequest } from '../types';
import type { Format, ArtPanel } from './studio';

export type Slot = 'picture' | ArtPanel;
export interface CampaignInput {
  consent: true;
  reviewImages: boolean;
  pieces: {
    format: Format;
    copy?: { request: GenerationRequest; concept: CampaignConcept };
    images: { slot: Slot; prompt: string; literal: boolean }[];
  }[];
}
export interface Direction {
  concept: string;
  message: string;
  visual: string;
}
export interface JobReport {
  status: string;
  finished: boolean;
  direction?: Direction;
  notes: string[];
  results: {
    format: Format;
    task: 'copy' | Slot;
    copy?: CampaignConcept;
    provider?: string;
    prompt?: string;
  }[];
}
export const jobsEndpoint = '/api/marketing-generator/jobs';
