import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { DataSource, In } from 'typeorm';
import { LeadAuthContext } from '@optimistic-tanuki/models/leads-contracts';
import {
  Lead,
  LeadApplicationRecord,
  LeadFlag,
  LeadOnboardingProfileRecord,
  LeadQualification,
  LeadTopic,
  LeadTopicLink,
} from '@optimistic-tanuki/models/leads-entities';

export type RetentionAction = 'trim' | 'erase';

export function opportunityData(
  source: DataSource,
  context: LeadAuthContext,
  action: RetentionAction | 'export'
) {
  const { userId, profileId, appScope } = context;
  if (!profileId || !userId || appScope !== 'leads-app')
    throw new ForbiddenException(
      'An active Opportunity Compass profile is required.'
    );
  if (!['export', 'trim', 'erase'].includes(action))
    throw new BadRequestException('Unknown data action');
  const owner = { profileId, userId, appScope };
  return source.transaction('REPEATABLE READ', async (manager) => {
    const profiles = manager.getRepository(LeadOnboardingProfileRecord);
    const drafts = manager.getRepository(LeadApplicationRecord);
    const interviews = await profiles.find({
      where: owner,
      order: { createdAt: 'DESC', id: 'DESC' },
    });
    const applications = await drafts.find({
      where: { profileId, userId },
      order: { version: 'DESC' },
    });
    const leads = await manager.getRepository(Lead).find({ where: owner });
    const leadId = In(leads.map((lead) => lead.id));
    const scores = manager.getRepository(LeadQualification);
    if (action === 'export') {
      const topics = await manager
        .getRepository(LeadTopic)
        .find({ where: owner });
      return {
        exportedAt: new Date().toISOString(),
        interviews,
        applications,
        leads,
        topics,
        links: await manager.getRepository(LeadTopicLink).find({
          where: { leadId, topicId: In(topics.map((topic) => topic.id)) },
        }),
        flags: await manager
          .getRepository(LeadFlag)
          .find({ where: { leadId, profileId, userId } }),
        qualifications: await scores.find({ where: { leadId } }),
      };
    }
    const retained = new Set<string>();
    const removeDrafts = applications.filter((draft) => {
      if (action === 'erase' || retained.has(draft.leadId)) return true;
      retained.add(draft.leadId);
      return false;
    });
    const oldInterviews = action === 'trim' ? interviews.slice(1) : interviews;
    const removedInterviews = await profiles.delete({
      ...owner,
      id: In(oldInterviews.map((row) => row.id)),
    });
    const removedDrafts = await drafts.delete({
      profileId,
      userId,
      id: In(removeDrafts.map((row) => row.id)),
    });
    const removedScores =
      action === 'erase' ? await scores.delete({ leadId }) : null;
    return {
      interviews: removedInterviews.affected ?? 0,
      applications: removedDrafts.affected ?? 0,
      qualifications: removedScores?.affected ?? 0,
    };
  });
}
