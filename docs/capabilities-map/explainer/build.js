// Builds docs/capabilities-map/explainer/index.html, the plain-English capability explainer page.
// Reads the platform-synced .colaberry/agent-domain.json and docs/stories/marketing.CAP.*.md,
// and injects them into template.html. Read-only on its inputs; safe to rerun (same input, same output).
// Usage (from the repo root): node docs/capabilities-map/explainer/build.js
// Fails loudly (exit 1) if an input is missing or a capability has no area mapping.
const fs=require('fs'),path=require('path');
const here=__dirname,repo=path.resolve(here,'../../..');
const d=JSON.parse(fs.readFileSync(path.join(repo,'.colaberry/agent-domain.json'),'utf8'));
const auth=Object.fromEntries(d.authority.map(a=>[a.capability_id,a]));
const area={
signals:'social_signal_discovery community_signal_detection signal_triage_and_prioritisation engagement_monitoring_and_intent_scoring platform_change_surveillance linkedin_comment_watch_and_reply_drafting brand_and_competitor_mention_monitoring',
outreach:'outreach_reply_drafting outreach_quality_gate outreach_reply_publication community_direct_message_response conversation_followup_sequencing outreach_post_verification outreach_daily_human_action_queue linkedin_relationship_action_suggestions outreach_lead_capture_and_scoring outreach_learning_loop outreach_consent_and_channel_suppression outreach_human_approval_gap_closure',
safety:'outreach_queue_supervision browser_session_reliability outreach_rate_and_circuit_control agent_write_authorization_enforcement outreach_coverage_and_blind_spot_reporting marketing_surface_problem_reporting',
content:'authority_content_drafting brand_registry_and_readiness channel_account_connection_and_credential_custody content_composition_and_variant_generation content_platform_fitness_validation content_approval_workflow brand_governance_enforcement banned_copy_compliance_scanning brand_social_publishing publishing_failure_and_handoff_recovery landing_page_generation_and_publication content_history_import_from_loomly content_idea_proposal_queue content_repurposing_and_template_library brand_network_connection_administration handoff_package_manual_publication platform_app_review_and_representation publishing_calendar_operations_ownership',
measure:'marketing_calendar_planning marketing_overview_and_attention_triage campaign_funnel_performance_analysis campaign_and_channel_metric_reporting multi_touch_attribution tracked_link_and_utm_governance brand_attribution_of_campaigns campaign_approval_and_golive marketing_department_strategy_planning outreach_conversion_attribution recurring_marketing_performance_reporting revenue_and_cost_metric_truthing metric_trust_escalation_decisions manager_marketing_brief_subscription marketing_agent_management_and_oversight',
intel:'ai_news_ingestion_and_card_publication intelligence_card_generation intelligence_card_prepublication_review free_tier_learner_journey_scoring free_tier_next_best_action_decisioning lifecycle_content_catalogue_projection'};
const amap={};for(const[k,v]of Object.entries(area))for(const id of v.split(' '))amap[id]=k;
const caps=d.capabilities.map(c=>{
 const id=c.capability_id.replace('marketing.','');
 const f=path.join(repo,'docs/stories/marketing.CAP.'+id+'.md');
 let outcome='',blockers=[],users='',tools=[];
 if(fs.existsSync(f)){const t=fs.readFileSync(f,'utf8').split(/\r?\n/);
  outcome=(t.slice(3).find(l=>l.trim()&&!l.startsWith('**'))||'').trim();
  const bi=t.findIndex(l=>l.trim()==='**Blocked by**');
  if(bi>0)for(let i=bi+1;i<t.length&&t[i].startsWith('- ');i++)blockers.push(t[i].slice(2));
  const u=t.find(l=>l.startsWith('Intended users:'));if(u)users=u.replace('Intended users:','').trim().replace(/\.$/,'');
  const ti=t.findIndex(l=>l.startsWith('**Tools this capability requires**'));
  if(ti>0){let i=ti+1;while(i<t.length&&!t[i].startsWith('- '))i++;for(;i<t.length&&t[i].startsWith('- ');i++)tools.push(t[i].slice(2));}
 }
 if(!amap[id]){console.error('build.js: no area mapping for',id,'- add it to the area table');process.exit(1);}
 return {id,name:c.name,area:amap[id]||'measure',built:c.implementation_state,src:c.classification,valid:c.requirement_validation_state,
  ceil:c.max_permitted_autonomy.replace('autonomy:',''),now:(auth[c.capability_id]?.effective_autonomy||'autonomy:R0').replace('autonomy:',''),
  human:c.human_decision,why:auth[c.capability_id]?.ceiling_reason||'',outcome,users,blockers,tools,
  ladder:(c.release_behaviour||[]).map(r=>({r:r.autonomy.replace('autonomy:',''),b:r.behaviour,a:r.acceptance_criteria}))};
});
const tpl=fs.readFileSync(path.join(here,'template.html'),'utf8');
if(!tpl.includes('/*DATA*/[]')){console.error('build.js: template.html has no /*DATA*/[] placeholder');process.exit(1);}
const json=JSON.stringify(caps).replace(/</g,'\u003c');
fs.writeFileSync(path.join(here,'index.html'),tpl.replace('/*DATA*/[]',()=>json));
console.log('build.js: wrote index.html with',caps.length,'capabilities');
