# S02 Owner Console inventory

Generated from the navigation model, mutation fixture and service clients. These lists overlap. Client calls can include unused helpers and omit requests made inside shared components. A shell-only page still needs server authorization. See [trial results](2026-12-14-owner-console.md) for evidence limits.

## 54 navigation entries

| Group      | Page                 | Path                                                    | Additional page permission  |
| ---------- | -------------------- | ------------------------------------------------------- | --------------------------- |
| home       | Home                 | /dashboard/home                                         | Shell only                  |
| people     | Users                | /dashboard/users                                        | users.read                  |
| people     | Roles                | /dashboard/roles                                        | roles.read                  |
| people     | Permissions          | /dashboard/permissions                                  | permissions.read            |
| people     | App access           | /dashboard/app-scopes                                   | appscopes.read              |
| people     | Statocyst            | /dashboard/statocyst                                    | users.read                  |
| people     | Access checker       | /dashboard/permissions-inspector                        | permissions.read            |
| towns      | All towns            | /dashboard/towns                                        | Shell only                  |
| towns      | Town overview        | /dashboard/towns/:townId/overview                       | Shell only                  |
| towns      | Town communities     | /dashboard/towns/:townId/communities                    | community.manage            |
| towns      | Communities          | /dashboard/communities                                  | community.manage            |
| towns      | Cities               | /dashboard/cities                                       | community.manage            |
| towns      | Daylight             | /dashboard/towns/:townId/daylight                       | town.configure              |
| towns      | Boundary review      | /dashboard/towns/:townId/boundary-review                | directory.review            |
| towns      | Address review       | /dashboard/towns/:townId/directory-address-review       | directory.review            |
| towns      | Identity review      | /dashboard/towns/:townId/directory-identity-review      | directory.review            |
| towns      | Link review          | /dashboard/towns/:townId/directory-link-review          | directory.review            |
| towns      | Duplicate review     | /dashboard/towns/:townId/directory-duplicates           | directory.review            |
| towns      | Listing reports      | /dashboard/towns/:townId/directory-listing-reports      | directory.review            |
| towns      | Listing suppressions | /dashboard/towns/:townId/directory-listing-suppressions | directory.review            |
| directory  | Acquisition runs     | /dashboard/directory-runs                               | directory.operate           |
| directory  | Taxonomy cases       | /dashboard/directory-taxonomy                           | directory.operate           |
| directory  | Taxonomy runs        | /dashboard/directory-taxonomy-runs                      | directory.operate           |
| directory  | Suspended bindings   | /dashboard/directory-suspended-bindings                 | directory.operate           |
| directory  | Directory jobs       | /dashboard/directory-jobs                               | directory.operate           |
| directory  | Rights               | /dashboard/directory-rights                             | directory.rights            |
| directory  | Withdrawals          | /dashboard/directory-withdrawals                        | directory.rights            |
| directory  | Exports              | /dashboard/directory-exports                            | directory.export            |
| directory  | Controls & metrics   | /dashboard/directory-operations                         | directory.operate           |
| moderation | Moderation queue     | /dashboard/moderation                                   | takedown.manage             |
| moderation | Daylight notices     | /dashboard/daylight                                     | takedown.manage             |
| moderation | Social moderation    | /dashboard/social-governance                            | content.report.review       |
| moderation | Forum moderation     | /dashboard/forum-governance                             | forum.moderate              |
| commerce   | Store overview       | /dashboard/store/overview                               | Shell only                  |
| commerce   | Products             | /dashboard/store/products                               | store.product.view          |
| commerce   | Catalog              | /dashboard/store/business-site                          | store.product.view          |
| commerce   | Orders               | /dashboard/store/orders                                 | store.order.view            |
| commerce   | Appointments         | /dashboard/store/appointments                           | store.appointment.view      |
| commerce   | Availability         | /dashboard/store/availability                           | Shell only                  |
| commerce   | Resources            | /dashboard/store/resources                              | Shell only                  |
| commerce   | Leads                | /dashboard/contacts                                     | contact-leads.read          |
| commerce   | Business sites       | /dashboard/business-sites                               | Shell only                  |
| commerce   | Hardware quotes      | /dashboard/store/hardware-quotes                        | hardware.operate            |
| apps       | Registry             | /dashboard/registry                                     | registry.manage             |
| apps       | App configs          | /dashboard/app-config                                   | app-config.read             |
| apps       | Config designer      | /dashboard/app-config/designer                          | app-config.read             |
| apps       | Themes               | /dashboard/theme                                        | app-config.read             |
| apps       | Tenants              | /dashboard/tenants                                      | app-config.update           |
| system     | Service health       | /dashboard/operations                                   | Shell only                  |
| system     | Deployments & OAuth  | /dashboard/deployments                                  | Shell only                  |
| system     | Release health       | /dashboard/release-health                               | Shell only                  |
| system     | Security             | /dashboard/security                                     | security.observability.read |
| system     | Performance          | /dashboard/performance                                  | security.observability.read |
| system     | Video processing     | /dashboard/video-processing                             | videos.video.update         |

## 65 documented mutation workflows

| Workflow                            | Endpoint                                                      | Expected permission          |
| ----------------------------------- | ------------------------------------------------------------- | ---------------------------- |
| User role assignment                | POST /api/permissions/assignment                              | users.update                 |
| User role unassignment              | DELETE /api/permissions/assignment/:assignmentId              | users.update                 |
| Role create                         | POST /api/permissions/role                                    | roles.create                 |
| Role update                         | PUT /api/permissions/role/:id                                 | roles.update                 |
| Role delete                         | DELETE /api/permissions/role/:id                              | roles.delete                 |
| Role permission add                 | POST /api/permissions/role/:roleId/permission/:permissionId   | roles.update                 |
| Role permission remove              | DELETE /api/permissions/role/:roleId/permission/:permissionId | roles.update                 |
| Permission create                   | POST /api/permissions/permission                              | permissions.create           |
| Permission update                   | PUT /api/permissions/permission/:id                           | permissions.update           |
| Permission delete                   | DELETE /api/permissions/permission/:id                        | permissions.delete           |
| App scope create                    | POST /api/permissions/app-scope                               | appscopes.create             |
| App scope update                    | PUT /api/permissions/app-scope/:id                            | appscopes.update             |
| App scope delete                    | DELETE /api/permissions/app-scope/:id                         | appscopes.delete             |
| App configuration create            | POST /api/app-config                                          | app-config.create            |
| App configuration update            | PUT /api/app-config/:id                                       | app-config.update            |
| App configuration delete            | DELETE /api/app-config/:id                                    | app-config.delete            |
| Theme persistence                   | PUT /api/app-config/:id                                       | app-config.update            |
| Product create                      | POST /api/store/products                                      | store.product.create         |
| Product update                      | PUT /api/store/products/:id                                   | store.product.update         |
| Product delete                      | DELETE /api/store/products/:id                                | store.product.delete         |
| Business-site catalog source update | PUT /api/business/site-config/catalog-source                  | business-site.catalog.update |
| Order status update                 | PUT /api/store/orders/:id                                     | store.order.update           |
| Subscription cancel                 | PUT /api/store/subscriptions/:id/cancel                       | store.subscription.cancel    |
| Appointment approve                 | PUT /api/store/appointments/:id/approve                       | store.appointment.approve    |
| Appointment deny                    | PUT /api/store/appointments/:id/deny                          | store.appointment.deny       |
| Appointment cancel                  | PUT /api/store/appointments/:id/cancel                        | store.appointment.cancel     |
| Appointment complete                | PUT /api/store/appointments/:id/complete                      | store.appointment.complete   |
| Appointment invoice                 | POST /api/store/appointments/:id/invoice                      | store.appointment.invoice    |
| Availability create                 | POST /api/store/availabilities                                | store.availability.create    |
| Availability update                 | PUT /api/store/availabilities/:id                             | store.availability.update    |
| Availability delete                 | DELETE /api/store/availabilities/:id                          | store.availability.delete    |
| Resource create                     | POST /api/store/resources                                     | store.resource.create        |
| Resource update                     | PUT /api/store/resources/:id                                  | store.resource.update        |
| Resource delete                     | DELETE /api/store/resources/:id                               | store.resource.delete        |
| Lead update                         | PATCH /api/contact/leads/:id                                  | contact-leads.update         |
| Lead response                       | POST /api/contact/leads/:id/respond                           | contact-leads.respond        |
| Social report update                | PUT /api/privacy/admin/reports/:id                            | community.manage             |
| Social content moderation           | PUT /api/privacy/admin/moderation                             | community.manage             |
| Forum topic update                  | PUT /api/forum/topic/:id                                      | forum.topic.update           |
| Forum thread update                 | PUT /api/forum/thread/:id                                     | forum.thread.update          |
| Forum report update                 | PUT /api/forum/admin/reports/:id                              | forum.moderate               |
| Forum thread moderation             | PUT /api/forum/admin/thread/:id/moderation                    | forum.moderate               |
| Forum post moderation               | PUT /api/forum/admin/post/:id/moderation                      | forum.moderate               |
| Community create                    | POST /api/social/community                                    | community.create             |
| Community update                    | PUT /api/social/community/:id                                 | community.update             |
| Community delete                    | DELETE /api/social/community/:id                              | community.delete             |
| City create                         | POST /api/social/community                                    | community.create             |
| City update                         | PUT /api/social/community/:id                                 | community.update             |
| City delete                         | DELETE /api/social/community/:id                              | community.delete             |
| Community member invite             | POST /api/communities/:id/members/invite                      | community.invite             |
| Community member role update        | PUT /api/communities/:id/members/:memberId/role               | community.manage             |
| Community member remove             | DELETE /api/communities/:id/members/:memberId                 | community.member.remove      |
| Community manager appoint           | POST /api/communities/:id/manager                             | community.manage             |
| Community manager revoke            | DELETE /api/communities/:id/manager                           | community.manage             |
| HAI lead update                     | PATCH /api/contact/hai/leads/:id                              | contact-leads.update         |
| HAI lead response                   | POST /api/contact/hai/leads/:id/respond                       | contact-leads.respond        |
| Retry one video                     | POST /api/videos/:id/retry-processing                         | videos.video.update          |
| Retry failed videos                 | POST /api/videos/processing/retry-failed                      | videos.video.update          |
| Operator report review              | PUT /api/privacy/operator/reports/:id                         | content.report.review        |
| Community member approve            | POST /api/social/community/members/:memberId/approve          | community.manage             |
| Community member reject             | POST /api/social/community/members/:memberId/reject           | community.manage             |
| Community member suspend            | POST /api/social/community/members/:memberId/suspend          | community.manage             |
| Community member reactivate         | POST /api/social/community/members/:memberId/reactivate       | community.manage             |
| Configuration publish               | POST /api/app-config/:id/publish                              | app-config.update            |
| Configuration rollback              | POST /api/app-config/:id/rollback                             | app-config.update            |

## 233 HTTP and generated client call sites

Expressions retain service-local variable names. SDK rows show the generated client method.

| Service                   | Operation                         | Transport | Expression                                                                                          |
| ------------------------- | --------------------------------- | --------- | --------------------------------------------------------------------------------------------------- |
| app-config                | getConfigurations                 | GET       | this.API_URL                                                                                        |
| app-config                | getConfiguration                  | GET       | ${this.API_URL}/${id}                                                                               |
| app-config                | getConfigurationByName            | GET       | ${this.API_URL}/by-name/${name}                                                                     |
| app-config                | getConfigurationByDomain          | GET       | ${this.API_URL}/by-domain/${domain}                                                                 |
| app-config                | createConfiguration               | POST      | this.API_URL                                                                                        |
| app-config                | updateConfiguration               | PUT       | ${this.API_URL}/${id}                                                                               |
| app-config                | publishConfiguration              | POST      | ${this.API_URL}/${id}/publish                                                                       |
| app-config                | rollbackConfiguration             | POST      | ${this.API_URL}/${id}/rollback                                                                      |
| app-config                | deleteConfiguration               | DELETE    | ${this.API_URL}/${id}                                                                               |
| app-scopes                | getAppScopes                      | GET       | ${this.API_URL}/app-scope                                                                           |
| app-scopes                | getAppScope                       | GET       | ${this.API_URL}/app-scope/${id}                                                                     |
| app-scopes                | getAppScopeByName                 | GET       | ${this.API_URL}/scope/${encodeURIComponent(name)}                                                   |
| app-scopes                | createAppScope                    | POST      | ${this.API_URL}/app-scope                                                                           |
| app-scopes                | updateAppScope                    | PUT       | ${this.API_URL}/app-scope/${id}                                                                     |
| app-scopes                | deleteAppScope                    | DELETE    | ${this.API_URL}/app-scope/${id}                                                                     |
| attention                 | fetchAttention                    | GET       | '/api/owner/attention'                                                                              |
| attention                 | fetchHealth                       | GET       | '/api/owner/health'                                                                                 |
| auth                      | login                             | POST      | ${this.API_URL}/authentication/login                                                                |
| auth                      | register                          | POST      | ${this.API_URL}/authentication/register                                                             |
| auth                      | logout                            | POST      | ${this.API_URL}/authentication/logout                                                               |
| auth                      | restoreSession                    | GET       | ${this.API_URL}/authentication/session                                                              |
| blog-catalog              | getMyCatalogs                     | SDK       | blogControllerFindMyCatalogs                                                                        |
| business-site-admin       | getSiteConfig                     | GET       | '/api/business/site-config'                                                                         |
| business-site-admin       | updateCommerceSettings            | PUT       | '/api/business/site-config/catalog-source'                                                          |
| business-site-admin       | updateSiteConfig                  | PUT       | '/api/business/site-config'                                                                         |
| community                 | getCommunities                    | SDK       | communitiesControllerListCommunities                                                                |
| community                 | getCommunity                      | SDK       | communityControllerGetCommunity                                                                     |
| community                 | getMyCommunities                  | SDK       | communitiesControllerGetMyCommunities                                                               |
| community                 | createCommunity                   | SDK       | communityControllerCreateCommunity                                                                  |
| community                 | updateCommunity                   | SDK       | communityControllerUpdateCommunity                                                                  |
| community                 | deleteCommunity                   | SDK       | communityControllerDeleteCommunity                                                                  |
| community                 | getCommunityMembers               | SDK       | communityControllerGetMembers                                                                       |
| community                 | updateMemberRole                  | SDK       | communitiesControllerUpdateMemberRole                                                               |
| community                 | removeMember                      | SDK       | communitiesControllerRemoveMember                                                                   |
| community                 | getMembershipAudit                | SDK       | communityControllerGetMembershipAudit                                                               |
| community                 | suspendMember                     | SDK       | communityControllerSuspendMember                                                                    |
| community                 | reactivateMember                  | SDK       | communityControllerReactivateMember                                                                 |
| community                 | approveMember                     | SDK       | communityControllerApproveMember                                                                    |
| community                 | rejectMember                      | SDK       | communityControllerRejectMember                                                                     |
| community                 | inviteMember                      | SDK       | communitiesControllerInviteMember                                                                   |
| community                 | getCommunityManager               | SDK       | communitiesControllerGetCommunityManager                                                            |
| community                 | appointManager                    | SDK       | communitiesControllerAppointManager                                                                 |
| community                 | revokeManager                     | SDK       | communitiesControllerRevokeManager                                                                  |
| community                 | getCities                         | SDK       | communitiesControllerListCommunities                                                                |
| contact-leads             | getHaiLeads                       | GET       | '/api/contact/hai/leads'                                                                            |
| contact-leads             | getLeads                          | SDK       | contactControllerFindAllLeads                                                                       |
| contact-leads             | getLead                           | GET       | /api/contact/hai/leads/${encodeURIComponent(id)}                                                    |
| contact-leads             | getLead                           | SDK       | contactControllerGetLead                                                                            |
| contact-leads             | updateLead                        | PATCH     | /api/contact/hai/leads/${encodeURIComponent(id)}                                                    |
| contact-leads             | updateLead                        | SDK       | contactControllerUpdateLead                                                                         |
| contact-leads             | respondToLead                     | POST      | /api/contact/hai/leads/${encodeURIComponent(id)}/respond                                            |
| contact-leads             | respondToLead                     | SDK       | contactControllerRespondToLead                                                                      |
| control-center            | getPublicStatus                   | GET       | ${this.apiUrl}/status/public                                                                        |
| control-center            | getRolloutPreview                 | GET       | ${this.apiUrl}/rollouts/preview?tag=${encodeURIComponent(tag)}                                      |
| control-center            | getLatestRollout                  | GET       | ${this.apiUrl}/rollouts/latest                                                                      |
| control-center            | startRollout                      | POST      | ${this.apiUrl}/rollouts/start                                                                       |
| control-center            | getOAuthInspection                | GET       | ${this.apiUrl}/oauth/inspect                                                                        |
| control-center            | getDeploymentHealth               | GET       | ${this.apiUrl}/deployment/health                                                                    |
| control-center            | getRolloutHistory                 | GET       | ${this.apiUrl}/rollouts/history?limit=${limit}                                                      |
| control-center            | getImages                         | GET       | ${this.apiUrl}/deployment/images                                                                    |
| control-center            | refreshImages                     | GET       | ${this.apiUrl}/deployment/images/refresh                                                            |
| control-center            | getOAuthProviders                 | GET       | ${this.apiUrl}/oauth/providers                                                                      |
| control-center            | getOAuthApps                      | GET       | ${this.apiUrl}/oauth/apps                                                                           |
| directory-admin           | listWithdrawals                   | GET       | ${this.api}/directory/withdrawals?limit=${limit}                                                    |
| directory-admin           | requestWithdrawal                 | POST      | ${this.api}/directory/withdrawals                                                                   |
| directory-admin           | getOperationsMetrics              | GET       | ${this.api}/directory/operations/metrics                                                            |
| directory-admin           | listOperatingControls             | GET       | ${this.api}/directory/operations/controls                                                           |
| directory-admin           | setOperatingControl               | POST      | ${this.api}/directory/operations/controls/${key}                                                    |
| directory-admin           | listRightsCases                   | GET       | ${this.api}/directory/rights-cases?${query}                                                         |
| directory-admin           | syncRightsCases                   | POST      | ${this.api}/directory/rights-cases/sync                                                             |
| directory-admin           | getRightsCase                     | GET       | ${this.api}/directory/rights-cases/${id}                                                            |
| directory-admin           | decideRightsCase                  | POST      | ${this.api}/directory/rights-cases/${id}/decisions                                                  |
| directory-admin           | undoRightsCaseDecision            | POST      | ${this.api}/directory/rights-cases/${id}/undo                                                       |
| directory-admin           | listTaxonomyMappings              | GET       | ${this.api}/directory/taxonomy/mappings                                                             |
| directory-admin           | listTaxonomyRuns                  | GET       | ${this.api}/directory/taxonomy/runs?limit=${limit}                                                  |
| directory-admin           | installTaxonomyMappings           | POST      | ${this.api}/directory/taxonomy/mappings/install                                                     |
| directory-admin           | startTaxonomyRun                  | POST      | ${this.api}/directory/taxonomy/runs                                                                 |
| directory-admin           | cancelTaxonomyRun                 | POST      | ${this.api}/directory/taxonomy/runs/${runId}/cancel                                                 |
| directory-admin           | rollbackTaxonomyRun               | POST      | ${this.api}/directory/taxonomy/runs/${runId}/rollback                                               |
| directory-admin           | listTaxonomyCases                 | GET       | ${this.api}/directory/taxonomy/cases?${query}                                                       |
| directory-admin           | raiseTaxonomyCase                 | POST      | ${this.api}/directory/taxonomy/cases                                                                |
| directory-admin           | getTaxonomyCase                   | GET       | ${this.api}/directory/taxonomy/cases/${id}                                                          |
| directory-admin           | dismissTaxonomyCase               | POST      | ${this.api}/directory/taxonomy/cases/${id}/dismiss                                                  |
| directory-admin           | decideTaxonomyCase                | POST      | ${this.api}/directory/taxonomy/cases/${id}/decisions                                                |
| directory-admin           | undoTaxonomyCaseDecision          | POST      | ${this.api}/directory/taxonomy/cases/${id}/undo                                                     |
| directory-admin           | listListingReports                | GET       | ${this.town(town)}/listing-reports                                                                  |
| directory-admin           | actOnListingReport                | POST      | ${this.town(town)}/listing-reports/${reportId}/${action}                                            |
| directory-admin           | listListingSuppressions           | GET       | ${this.town(town)}/listing-suppressions                                                             |
| directory-admin           | suppressListing                   | POST      | ${this.town(town)}/listing-suppressions                                                             |
| directory-admin           | liftListingSuppression            | POST      | ${this.town(town)}/listing-suppressions/${suppressionId}/lift                                       |
| directory-admin           | searchListings                    | GET       | ${this.town(town)}/local-evaluation-listings                                                        |
| directory-admin           | listDuplicateCases                | GET       | ${this.town(town)}/duplicate-cases?${query}                                                         |
| directory-admin           | getDuplicateCase                  | GET       | ${this.town(town)}/duplicate-cases/${caseId}                                                        |
| directory-admin           | decideDuplicateCase               | POST      | ${this.town(town)}/duplicate-cases/${caseId}/decide                                                 |
| directory-admin           | listDuplicateSamples              | GET       | ${this.town(town)}/duplicate-cases/samples                                                          |
| directory-admin           | createDuplicateSample             | POST      | ${this.town(town)}/duplicate-cases/samples                                                          |
| directory-admin           | getDuplicateSample                | GET       | ${this.town(town)}/duplicate-cases/samples/${sampleId}                                              |
| directory-admin           | judgeDuplicateSample              | POST      | ${this.town(town)}/duplicate-cases/samples/${sampleId}/judge                                        |
| directory-admin           | getIdentityQueue                  | GET       | ${this.town(town)}/business-identity-review                                                         |
| directory-admin           | recordIdentityDecision            | POST      | ${this.town(town)}/business-identity-review/decisions                                               |
| directory-admin           | getIdentityDetail                 | GET       | ${this.town(town)}/business-identity-review/${businessId}                                           |
| directory-admin           | undoIdentityDecision              | POST      | ${this.town(town)}/business-identity-review/${businessId}/undo                                      |
| directory-admin           | listAddressCandidates             | GET       | ${this.town(town)}/address-review-candidates?${query}                                               |
| directory-admin           | getAddressCandidate               | GET       | ${this.town(town)}/address-review-candidates/${candidateId}                                         |
| directory-admin           | decideAddressCandidate            | POST      | ${this.town(town)}/address-review-candidates/${candidateId}/decisions                               |
| directory-admin           | undoAddressDecision               | POST      | ${this.town(town)}/address-review-candidates/${candidateId}/undo                                    |
| directory-admin           | getRunBudget                      | GET       | ${this.api}/directory/runs/budget                                                                   |
| directory-admin           | getRunReleases                    | GET       | ${this.api}/directory/runs/releases                                                                 |
| directory-admin           | actOnRelease                      | POST      | ${this.api}/directory/runs/releases/${release}/${action}                                            |
| directory-admin           | listRuns                          | GET       | ${this.api}/directory/runs?${query}                                                                 |
| directory-admin           | getRun                            | GET       | ${this.api}/directory/runs/${id}                                                                    |
| directory-admin           | actOnRun                          | POST      | ${this.api}/directory/runs/${runId}/${action}                                                       |
| directory-admin           | importRunHistory                  | POST      | ${this.api}/directory/runs/history/import                                                           |
| directory-admin           | runTown                           | POST      | ${this.api}/directory/runs/towns/${townId}/run                                                      |
| directory-admin           | getBoundaryCandidate              | GET       | ${this.town(townId)}/boundary-candidate                                                             |
| directory-admin           | recordBoundaryDecision            | POST      | ${this.town(townId)}/boundary-decisions                                                             |
| directory-admin           | listLinkRequests                  | GET       | ${this.town(town)}/business-link-requests${ cursor ? '?cursor=' + encodeURIComponent(cursor) : '' } |
| directory-admin           | getLinkListing                    | GET       | ${this.town(town)}/local-evaluation-listings/${listingId}${ adult ? '?adult=1' : '' }               |
| directory-admin           | getCommunity                      | GET       | ${this.api}/social/community/${communityId}                                                         |
| directory-admin           | reviewBusinessLink                | POST      | ${this.town( town )}/local-evaluation-listings/${listingId}/business-link/reviews                   |
| directory-admin           | listExports                       | GET       | ${this.api}/directory/exports?limit=${limit}                                                        |
| directory-admin           | requestExport                     | POST      | ${this.api}/directory/exports                                                                       |
| directory-admin           | retryExport                       | POST      | ${this.api}/directory/exports/${jobId}/retry                                                        |
| directory-admin           | downloadExport                    | GET       | ${this.api}/directory/exports/${jobId}/artifact                                                     |
| directory-admin           | deactivateTaxonomyMapping         | POST      | ${this.api}/directory/taxonomy/mappings/${encodeURIComponent( versionId )}/deactivate               |
| directory-admin           | activateTaxonomyMapping           | POST      | ${this.api}/directory/taxonomy/mappings/${encodeURIComponent( versionId )}/activate                 |
| directory-admin           | listSuspendedBindings             | GET       | ${this.api}/directory/reviewed-bindings?${q}                                                        |
| directory-admin           | revalidateBinding                 | POST      | ${this.api}/directory/reviewed-bindings/${id}/revalidate                                            |
| directory-admin           | getBoundaryLock                   | GET       | ${this.town(townId)}/boundary-lock                                                                  |
| directory-admin           | lockBoundary                      | POST      | ${this.town(townId)}/boundary-lock                                                                  |
| directory-admin           | unlockBoundary                    | POST      | ${this.town(townId)}/boundary-unlock                                                                |
| directory-admin           | startRenormalizeJob               | POST      | ${this.api}/directory/jobs/renormalize                                                              |
| directory-admin           | getJob                            | GET       | ${this.api}/directory/jobs/${id}                                                                    |
| forum                     | getTopics                         | GET       | ${this.API_URL}/topics                                                                              |
| forum                     | getThreads                        | GET       | ${this.API_URL}/threads                                                                             |
| forum                     | getPosts                          | GET       | ${this.API_URL}/posts                                                                               |
| forum                     | getReports                        | GET       | ${this.API_URL}/admin/reports                                                                       |
| forum                     | updateTopic                       | PUT       | ${this.API_URL}/topic/${id}                                                                         |
| forum                     | updateThread                      | PUT       | ${this.API_URL}/thread/${id}                                                                        |
| forum                     | updateReport                      | PUT       | ${this.API_URL}/admin/reports/${id}                                                                 |
| forum                     | moderateThread                    | PUT       | ${this.API_URL}/admin/thread/${id}/moderation                                                       |
| forum                     | moderatePost                      | PUT       | ${this.API_URL}/admin/post/${id}/moderation                                                         |
| hardware-quotes           | getSupplierOffers                 | GET       | ${this.apiUrl}/supplier-offers                                                                      |
| hardware-quotes           | searchAmazonBusinessOffers        | POST      | ${this.apiUrl}/supplier-offers/amazon/search                                                        |
| hardware-quotes           | issueCommercialQuote              | POST      | ${this.apiUrl}/quotes                                                                               |
| hardware-quotes           | acceptCommercialQuote             | POST      | ${this.apiUrl}/quotes/${encodeURIComponent(quoteId)}/accept                                         |
| hardware-quotes           | commitCommercialProposal          | POST      | ${this.apiUrl}/quotes/${encodeURIComponent(quoteId)}/commit                                         |
| hardware-quotes           | downloadClientDeploymentArtifacts | POST      | ${this.apiUrl}/quotes/${encodeURIComponent( quoteId )}/deployment-artifacts                         |
| moderation-queue          | act                               | POST      | ${TAKEDOWN_NOTICES_URL}/${item.id}/act                                                              |
| moderation-queue          | fetch                             | GET       | TAKEDOWN_NOTICES_URL                                                                                |
| owner-access              | fetch                             | GET       | /api/permissions/user-roles/${encodeURIComponent(profileId)}                                        |
| performance-observability | summary                           | GET       | '/api/performance/summary'                                                                          |
| performance-observability | alerts                            | GET       | '/api/performance/alerts'                                                                           |
| performance-observability | runtime                           | GET       | '/api/performance/runtime'                                                                          |
| performance-observability | acknowledge                       | POST      | /api/performance/alerts/${encodeURIComponent(id)}/acknowledge                                       |
| permissions               | getPermissions                    | GET       | ${this.API_URL}/permission                                                                          |
| permissions               | getPermission                     | GET       | ${this.API_URL}/permission/${id}                                                                    |
| permissions               | createPermission                  | POST      | ${this.API_URL}/permission                                                                          |
| permissions               | updatePermission                  | PUT       | ${this.API_URL}/permission/${id}                                                                    |
| permissions               | deletePermission                  | DELETE    | ${this.API_URL}/permission/${id}                                                                    |
| registry-management       | getWorking                        | GET       | this.apiUrl + '/working'                                                                            |
| registry-management       | getRegistry                       | GET       | ${this.apiUrl}/apps                                                                                 |
| registry-management       | updateRegistry                    | POST      | ${this.apiUrl}/apps                                                                                 |
| registry-management       | publishRegistry                   | POST      | ${this.apiUrl}/publish                                                                              |
| registry-management       | rollbackRegistry                  | POST      | ${this.apiUrl}/rollback                                                                             |
| registry-management       | getLinks                          | GET       | ${this.apiUrl}/links                                                                                |
| registry-management       | updateLinks                       | POST      | ${this.apiUrl}/links                                                                                |
| registry-management       | getAuditLog                       | GET       | ${this.apiUrl}/audit-log                                                                            |
| registry-management       | getDrift                          | GET       | ${this.apiUrl}/drift                                                                                |
| registry-management       | exportYaml                        | GET       | ${this.apiUrl}/export                                                                               |
| roles                     | getRoles                          | GET       | ${this.API_URL}/role                                                                                |
| roles                     | getRole                           | GET       | ${this.API_URL}/role/${id}                                                                          |
| roles                     | createRole                        | POST      | ${this.API_URL}/role                                                                                |
| roles                     | updateRole                        | PUT       | ${this.API_URL}/role/${id}                                                                          |
| roles                     | deleteRole                        | DELETE    | ${this.API_URL}/role/${id}                                                                          |
| roles                     | addPermissionToRole               | POST      | ${this.API_URL}/role/${roleId}/permission/${permissionId}                                           |
| roles                     | removePermissionFromRole          | DELETE    | ${this.API_URL}/role/${roleId}/permission/${permissionId}                                           |
| roles                     | assignRole                        | POST      | ${this.API_URL}/assignment                                                                          |
| roles                     | unassignRole                      | DELETE    | ${this.API_URL}/assignment/${assignmentId}                                                          |
| roles                     | previewBulkRoleMutation           | POST      | ${this.API_URL}/assignment/bulk/preview                                                             |
| roles                     | executeBulkRoleMutation           | POST      | ${this.API_URL}/assignment/bulk                                                                     |
| roles                     | getUserRoles                      | GET       | ${this.API_URL}/user-roles/${profileId}                                                             |
| security-observability    | events                            | GET       | '/api/security/events'                                                                              |
| security-observability    | metrics                           | GET       | '/api/security/metrics'                                                                             |
| social-governance         | getReports                        | GET       | this.API_URL                                                                                        |
| social-governance         | getOperatorReports                | GET       | '/api/privacy/operator/reports'                                                                     |
| social-governance         | updateOperatorReport              | PUT       | /api/privacy/operator/reports/${id}                                                                 |
| social-governance         | updateReport                      | PUT       | ${this.API_URL}/${id}                                                                               |
| social-governance         | moderateContent                   | PUT       | this.MODERATION_URL                                                                                 |
| store                     | getProducts                       | SDK       | storeControllerFindAllProducts                                                                      |
| store                     | getWorkspaceProducts              | SDK       | storeControllerFindOwnerProducts                                                                    |
| store                     | getMyCatalogs                     | SDK       | storeControllerFindMyCatalogs                                                                       |
| store                     | getProduct                        | SDK       | storeControllerFindOneProduct                                                                       |
| store                     | createProduct                     | SDK       | storeControllerCreateProduct                                                                        |
| store                     | updateProduct                     | SDK       | storeControllerUpdateProduct                                                                        |
| store                     | deleteProduct                     | SDK       | storeControllerRemoveProduct                                                                        |
| store                     | getOrders                         | SDK       | storeControllerFindAllOrders                                                                        |
| store                     | getUserOrders                     | SDK       | storeControllerFindUserOrders                                                                       |
| store                     | getOrder                          | SDK       | storeControllerFindOneOrder                                                                         |
| store                     | updateOrder                       | SDK       | storeControllerUpdateOrder                                                                          |
| store                     | getDonations                      | GET       | '/api/donations'                                                                                    |
| store                     | getSubscriptions                  | SDK       | storeControllerFindAllSubscriptions                                                                 |
| store                     | getUserSubscriptions              | SDK       | storeControllerFindUserSubscriptions                                                                |
| store                     | cancelSubscription                | SDK       | storeControllerCancelSubscription                                                                   |
| store                     | getAppointments                   | SDK       | storeControllerFindAllAppointments                                                                  |
| store                     | getUserAppointments               | SDK       | storeControllerFindUserAppointments                                                                 |
| store                     | getAppointment                    | SDK       | storeControllerFindOneAppointment                                                                   |
| store                     | createAppointment                 | SDK       | storeControllerCreateAppointment                                                                    |
| store                     | updateAppointment                 | SDK       | storeControllerUpdateAppointment                                                                    |
| store                     | approveAppointment                | SDK       | storeControllerApproveAppointment                                                                   |
| store                     | denyAppointment                   | SDK       | storeControllerDenyAppointment                                                                      |
| store                     | cancelAppointment                 | SDK       | storeControllerCancelAppointment                                                                    |
| store                     | completeAppointment               | SDK       | storeControllerCompleteAppointment                                                                  |
| store                     | generateInvoice                   | SDK       | storeControllerGenerateInvoice                                                                      |
| store                     | getAvailabilities                 | SDK       | storeControllerFindAllAvailabilities                                                                |
| store                     | getOwnerAvailabilities            | SDK       | storeControllerFindOwnerAvailabilities                                                              |
| store                     | getAvailability                   | SDK       | storeControllerFindOneAvailability                                                                  |
| store                     | createAvailability                | SDK       | storeControllerCreateAvailability                                                                   |
| store                     | updateAvailability                | SDK       | storeControllerUpdateAvailability                                                                   |
| store                     | deleteAvailability                | SDK       | storeControllerRemoveAvailability                                                                   |
| store                     | getResources                      | SDK       | storeControllerFindAllResources                                                                     |
| store                     | getResourcesByType                | SDK       | storeControllerFindResourcesByType                                                                  |
| store                     | getResource                       | SDK       | storeControllerFindOneResource                                                                      |
| store                     | createResource                    | SDK       | storeControllerCreateResource                                                                       |
| store                     | updateResource                    | SDK       | storeControllerUpdateResource                                                                       |
| store                     | deleteResource                    | SDK       | storeControllerRemoveResource                                                                       |
| store                     | checkResourceAvailability         | SDK       | storeControllerCheckResourceAvailability                                                            |
| users                     | getProfiles                       | SDK       | profileControllerGetAllProfiles                                                                     |
| users                     | getProfile                        | SDK       | profileControllerGetProfileById                                                                     |
| users                     | updateProfile                     | SDK       | profileControllerUpdateProfile                                                                      |
| video-processing          | getOverview                       | GET       | ${this.apiUrl}/processing/overview                                                                  |
| video-processing          | retry                             | POST      | ${this.apiUrl}/${id}/retry-processing                                                               |
| video-processing          | retryFailed                       | POST      | ${this.apiUrl}/processing/retry-failed                                                              |
