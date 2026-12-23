# Task: Safe Saved-Search Updates

## Task Description

You will work on a saved-search application with a React frontend and the API (there are several backend variations that you can repurpose: Node, .NET, Java, Rails, PHP, ....

Users have reported that editing one saved-search filter can remove filters they did not change. There is also a separate issue where two users editing the same saved search can overwrite each other's changes without any warning.

Your task is to make saved-search updates safe and correct across the frontend and API.

## Task Scope and Expectations

When a user changes one filter, all filters they did not change must remain unchanged.

When a user explicitly clears a filter, only that filter should be removed. Filters that are not included in an update should remain unchanged.

The application must safely handle concurrent edits. If two users update the same saved search using the same version, one update should succeed, and the outdated update should be rejected with a 409 response.

Add a regression test that verifies the update flow across the frontend and API. It must pass against your solution and fail against the provided defective reference implementation. This test is reviewed as part of your submission; it is not one of the automated npm run verify checks.

## Technical Requirements

The supplied starter repository includes a React frontend and a Node API. It has no external runtime dependencies and runs on Node 18 or later. Please read the README.md in the repository before you start.

Before starting, read docs/incident.md, docs/api-contract.md, and docs/ai-recommendation.md.

You may update the frontend, API, API contract documentation, and tests as needed to meet the task scope. Do not add authentication, a database, a build tool, a new UI framework, or unrelated features.

Do not modify scripts/verify.js or test/reference_defect.js.

## AI Use

Use AI tools as part of this task. You remain responsible for reviewing and validating all AI-assisted work before submission.

Complete AI_WORKFLOW.md with one concrete example of an AI-generated suggestion that was incorrect or incomplete, how you identified the issue, and how you validated the correction.

## Validation

Run npm test and npm run verify before you begin. The provided tests are intentionally incomplete: npm test starts green, while npm run verify starts with three failing checks.

Your final submission must keep npm test passing and make all three checks in npm run verify pass.

## Task Delivery

Submit your completed repository and keep the Git history created while working on the task. Do not squash commits or replace the repository history before submission. Include a completed AI_WORKFLOW.md with the before-and-after output of npm test and npm run verify, one concrete caught-AI-failure, and a short ownership note explaining your main implementation decisions and validation approach.
