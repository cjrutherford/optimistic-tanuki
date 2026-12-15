import { z } from 'zod/v3';

const text = z.string();
const id = text.min(1);
const filename = text.regex(/^[a-zA-Z0-9_-]+$/);
const channel = z.enum(['web', 'email', 'social']);
const material = z.enum(['flyer', 'brochure', 'business-card', 'web-ad']);
const color = text;
export const requestSchema = z.object({
  studioFormat: z
    .enum(['flyer', 'poster', 'email', 'ad', 'card', 'brochure', 'social'])
    .optional(),
  offeringKind: z.enum(['preset-app', 'service', 'library', 'custom-app']),
  selectedOfferingId: id.nullable(),
  customApp: z.object({
    name: text,
    category: text,
    summary: text,
    features: text,
    differentiators: text,
    primaryGoal: text,
  }),
  customers: text.optional(),
  location: text.optional(),
  promotion: text.optional(),
  destination: text.optional(),
  audienceId: id,
  campaignIntent: z.enum(['awareness', 'conversion', 'launch']),
  channel,
  secondaryChannels: z.array(channel).max(2),
  tone: z.enum(['editorial', 'direct', 'technical', 'warm']),
  includeAiPolish: z.boolean(),
  deliverables: z.array(
    z.object({
      type: material,
      formatId: id,
      quantity: z.number().int().positive().max(100),
    })
  ),
  brand: z.object({
    treatment: z.enum(['studio', 'editorial', 'bold']).optional(),
    businessName: text,
    tagline: text,
    primaryColor: color,
    secondaryColor: color,
    accentColor: color,
    visualStyle: text,
    logoUrl: text,
  }),
  visualDirection: text,
  generateImages: z.boolean(),
});
const block = { id, label: text, value: text };
const surface = z.object({
  artProvider: z.enum(['Fooocus', 'ComfyUI', 'Upload']).optional(),
  artSubject: text.optional(),
  artVersion: z.number().int().nonnegative().optional(),
  id,
  label: text,
  type: z.enum(['front', 'back', 'inside-left', 'inside-right', 'single']),
  textBlocks: z.array(
    z.object({
      ...block,
      role: z.enum(['headline', 'subheadline', 'body', 'cta', 'contact']),
    })
  ),
  imageSlots: z.array(
    z.object({
      id,
      prompt: text,
      alt: text,
      imageUrl: text.nullable(),
      status: z.enum(['prompt-ready', 'prompt-disabled', 'queued', 'complete']),
      imageBase64: text.nullish(),
      errorMessage: text.nullish(),
    })
  ),
});
const asset = z.object({
  id,
  type: material,
  formatId: id,
  label: text,
  canvas: z.object({
    width: z.number().positive(),
    height: z.number().positive(),
    unit: z.literal('px'),
    dpi: z.number().optional(),
  }),
  layoutVariant: text,
  templateFamily: z
    .enum([
      'print-flyer',
      'print-brochure',
      'print-business-card',
      'web-display-ad',
      'web-landing-promo',
    ])
    .optional(),
  templateName: text.optional(),
  surfaces: z.array(surface),
  downloadFileName: filename,
  isPrimary: z.boolean(),
});
const output = z.object({
  id: filename,
  type: z.enum(['landing-page', 'email-sequence', 'social-campaign']),
  label: text,
  summary: text,
  isPrimary: z.boolean(),
  blocks: z.array(
    z.object({
      ...block,
      role: z.enum([
        'hero',
        'supporting',
        'proof',
        'cta',
        'subject',
        'preview',
        'caption',
        'hook',
      ]),
    })
  ),
});
export const conceptsSchema = z.array(
  z.object({
    id: filename,
    angle: text,
    generationMode: z.enum(['template', 'hybrid', 'llm']),
    generationProvenance: z
      .enum(['template-only', 'ai-enriched', 'ai-generated', 'ai-fallback'])
      .optional(),
    workflowStatus: z
      .enum(['candidate', 'shortlisted', 'selected', 'archived'])
      .optional(),
    rubric: z
      .object({
        clarity: z.number(),
        differentiation: z.number(),
        specificity: z.number(),
        actionability: z.number(),
      })
      .optional(),
    brochureCopy: z
      .object({ insideLeft: text, insideCenter: text, insideRight: text })
      .optional(),
    headline: text,
    subheadline: text,
    cta: text,
    channelLabel: text,
    audienceLabel: text,
    sectionType: text,
    positioning: text.optional(),
    valueProposition: text.optional(),
    objectives: z.array(text).optional(),
    proofPoints: z.array(text).optional(),
    deliveryModel: z
      .enum(['hosted', 'self-hosted', 'hybrid', 'npm-package'])
      .optional(),
    pricingModel: z
      .enum(['metered', 'block-usage', 'subscription-unlimited', 'free'])
      .optional(),
    selfHostedNote: text.optional(),
    sections: z.array(z.object({ title: text, body: text })),
    channelOutputs: z.array(output),
    materialOutputs: z.array(asset),
  })
);
const timestamp = text.refine((value) => Number.isFinite(Date.parse(value)));
const snapshot = z.object({
  id,
  name: text,
  createdAt: timestamp,
  request: requestSchema,
  concepts: conceptsSchema,
  selectedConceptId: text,
  decisionSummary: text.optional(),
});
export const workspaceSchema = snapshot.extend({
  updatedAt: timestamp,
  versions: z.array(snapshot).default([]),
});
export const projectFile = z.object({
  format: z.literal('signal-foundry'),
  version: z.literal(1),
  workspace: workspaceSchema,
});
