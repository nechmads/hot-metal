/**
 * OpenAPI 3.1.0 specification for the Hot Metal Agents API v1.
 *
 * Exported as a plain object so it can be served as JSON from the
 * /agents-api/v1/openapi.json endpoint.
 */

import { PUBLICATION_TEMPLATE_IDS } from '@hotmetal/content-core'

const BASE_URL = 'https://hotmetalapp.com'

const errorResponse = (description: string) => ({
	description,
	content: {
		'application/json': {
			schema: { $ref: '#/components/schemas/ErrorResponse' },
		},
	},
})

const quotaErrorResponse = {
	description: 'Quota exceeded — upgrade plan for higher limits',
	content: {
		'application/json': {
			schema: { $ref: '#/components/schemas/QuotaErrorResponse' },
		},
	},
}

const jsonBody = (schema: Record<string, unknown>, required = true) => ({
	...(required ? { required: true } : {}),
	content: { 'application/json': { schema } },
})

export const openapiSpec = {
	openapi: '3.1.0',
	info: {
		title: 'Hot Metal Agents API',
		version: '1.0.0',
		description:
			'Public REST API for AI agents to manage publications, topics, ideas, drafts, and publishing on the Hot Metal platform. Authenticate with a `Bearer hm_*` API key.',
		contact: { email: 'hello@hotmetalapp.com' },
	},
	servers: [{ url: `${BASE_URL}/agents-api/v1`, description: 'Production' }],
	security: [{ apiKeyAuth: [] }],

	// ── Paths ──────────────────────────────────────────────────────────────

	paths: {
		// ── Me ──
		'/me': {
			get: {
				operationId: 'getMe',
				summary: 'Get current user',
				description:
					'Returns the authenticated user profile derived from the API key.',
				tags: ['User'],
				responses: {
					200: {
						description: 'Current user info',
						content: {
							'application/json': {
								schema: {
									type: 'object',
									properties: {
										data: { $ref: '#/components/schemas/User' },
									},
								},
							},
						},
					},
					401: errorResponse('Invalid or missing API key'),
				},
			},
		},

		// ── Publications list + create ──
		'/publications': {
			get: {
				operationId: 'listPublications',
				summary: 'List publications',
				description:
					'Returns all publications owned by the authenticated user.',
				tags: ['Publications'],
				responses: {
					200: {
						description: 'Array of publications',
						content: {
							'application/json': {
								schema: {
									type: 'object',
									properties: {
										data: {
											type: 'array',
											items: { $ref: '#/components/schemas/Publication' },
										},
									},
								},
							},
						},
					},
				},
			},
			post: {
				operationId: 'createPublication',
				summary: 'Create a publication',
				description:
					'Creates a new publication and syncs it with the CMS. Subject to tier limits on publication count.',
				tags: ['Publications'],
				requestBody: jsonBody({
					type: 'object',
					required: ['name', 'slug'],
					properties: {
						name: { type: 'string', description: 'Publication name' },
						slug: {
							type: 'string',
							pattern: '^[a-z0-9]+(?:-[a-z0-9]+)*$',
							maxLength: 63,
							description:
								'URL slug (lowercase, hyphens only). It is also the blog address (<slug>.hotmetalapp.com), so it must be unused and not a reserved name.',
						},
						description: { type: 'string' },
						writingTone: { type: 'string' },
						defaultAuthor: { type: 'string' },
						autoPublishMode: { $ref: '#/components/schemas/AutoPublishMode' },
						cadencePostsPerWeek: { type: 'integer', minimum: 1 },
						scoutSchedule: { $ref: '#/components/schemas/ScoutSchedule' },
						timezone: {
							type: 'string',
							description: 'IANA timezone (e.g. America/New_York)',
						},
						templateId: {
							type: 'string',
							enum: [...PUBLICATION_TEMPLATE_IDS],
							description: 'The blog design. Defaults to starter.',
						},
						tagline: {
							type: ['string', 'null'],
							maxLength: 160,
							description: 'Short line shown under the blog name. Empty clears it.',
						},
					},
				}),
				responses: {
					201: {
						description: 'Publication created',
						content: {
							'application/json': {
								schema: {
									type: 'object',
									properties: {
										data: { $ref: '#/components/schemas/Publication' },
									},
								},
							},
						},
					},
					400: errorResponse('Validation error (bad slug, timezone, etc.)'),
					403: quotaErrorResponse,
					409: errorResponse('The slug is already taken or reserved'),
				},
			},
		},

		// ── Publication by ID ──
		'/publications/{id}': {
			get: {
				operationId: 'getPublication',
				summary: 'Get a publication',
				description: 'Returns a single publication with its topics array.',
				tags: ['Publications'],
				parameters: [{ $ref: '#/components/parameters/PublicationId' }],
				responses: {
					200: {
						description: 'Publication with topics',
						content: {
							'application/json': {
								schema: {
									type: 'object',
									properties: {
										data: {
											$ref: '#/components/schemas/PublicationWithTopics',
										},
									},
								},
							},
						},
					},
					404: errorResponse('Publication not found'),
				},
			},
			patch: {
				operationId: 'updatePublication',
				summary: 'Update a publication',
				description: 'Updates publication settings. All fields are optional.',
				tags: ['Publications'],
				parameters: [{ $ref: '#/components/parameters/PublicationId' }],
				requestBody: jsonBody(
					{
						type: 'object',
						properties: {
							name: { type: 'string' },
							slug: {
								type: 'string',
								pattern: '^[a-z0-9]+(?:-[a-z0-9]+)*$',
								maxLength: 63,
								description: 'Must be unused and not a reserved name.',
							},
							description: { type: ['string', 'null'] },
							writingTone: { type: ['string', 'null'] },
							defaultAuthor: { type: 'string' },
							autoPublishMode: { $ref: '#/components/schemas/AutoPublishMode' },
							cadencePostsPerWeek: { type: 'integer', minimum: 1 },
							scoutSchedule: { $ref: '#/components/schemas/ScoutSchedule' },
							timezone: { type: 'string' },
							scoutEnabled: {
								type: 'boolean',
								description:
									'When false, automation is paused: the scout will not run on its schedule. The saved schedule is preserved and resumes when set back to true.',
							},
							styleId: { type: ['string', 'null'] },
							templateId: {
								type: 'string',
								enum: [...PUBLICATION_TEMPLATE_IDS],
							},
							tagline: {
								type: ['string', 'null'],
								maxLength: 160,
								description: 'Short line shown under the blog name. Empty or null clears it.',
							},
							feedFullEnabled: { type: 'boolean' },
							feedPartialEnabled: { type: 'boolean' },
							commentsEnabled: { type: 'boolean' },
							writerImagesEnabled: {
								type: 'boolean',
								description: 'Whether the writing partner may make images (diagrams, charts, pictures) and put them into stories.',
							},
							commentsModeration: {
								type: 'string',
								enum: ['auto-approve', 'pre-approve'],
							},
						},
					},
					false,
				),
				responses: {
					200: {
						description: 'Updated publication',
						content: {
							'application/json': {
								schema: {
									type: 'object',
									properties: {
										data: { $ref: '#/components/schemas/Publication' },
									},
								},
							},
						},
					},
					400: errorResponse('Validation error'),
					403: quotaErrorResponse,
					404: errorResponse('Publication not found'),
					409: errorResponse('The new slug is already taken or reserved'),
				},
			},
			delete: {
				operationId: 'deletePublication',
				summary: 'Delete a publication',
				description:
					'Deletes the publication with its topics and ideas; writing sessions stay. A dedicated EmDash instance is torn down first, and a connected custom domain is released so it can be connected to another publication.',
				tags: ['Publications'],
				parameters: [{ $ref: '#/components/parameters/PublicationId' }],
				responses: {
					200: {
						description: 'Deleted',
						content: {
							'application/json': {
								schema: {
									type: 'object',
									properties: {
										data: { $ref: '#/components/schemas/DeletedResponse' },
									},
								},
							},
						},
					},
					404: errorResponse('Publication not found'),
				},
			},
		},

		// ── Posts ──
		'/publications/{id}/posts': {
			get: {
				operationId: 'listPosts',
				summary: 'List published posts',
				description:
					'Returns published posts for the publication from the CMS, newest first. Page with `limit` and `offset` to walk a whole archive. Returns an empty array if no CMS link exists.',
				tags: ['Publications'],
				parameters: [
					{ $ref: '#/components/parameters/PublicationId' },
					{
						name: 'limit',
						in: 'query',
						required: false,
						schema: { type: 'integer', minimum: 1, maximum: 100, default: 50 },
						description:
							'Posts per page (max 100 — both CMS backends cap there).',
					},
					{
						name: 'offset',
						in: 'query',
						required: false,
						schema: { type: 'integer', minimum: 0, default: 0 },
						description: 'Posts to skip.',
					},
				],
				responses: {
					200: {
						description: 'Array of posts',
						content: {
							'application/json': {
								schema: {
									type: 'object',
									properties: {
										data: {
											type: 'array',
											items: { $ref: '#/components/schemas/Post' },
										},
									},
								},
							},
						},
					},
					400: errorResponse('Invalid limit or offset'),
					404: errorResponse('Publication not found'),
				},
			},
			post: {
				operationId: 'createPost',
				summary: 'Create a post you wrote yourself',
				description:
					"Stores a post from content you already have, exactly as given — the counterpart to `generateDraft`, which asks the writer agent to research and write something new. Markdown is rendered to HTML on write, so the two never drift. Set `publishedAt` to backdate a post, which is how existing content is imported without the whole archive landing on today's date. Does not count against the weekly post quota, which meters writer-agent sessions.",
				tags: ['Publications'],
				parameters: [{ $ref: '#/components/parameters/PublicationId' }],
				requestBody: jsonBody({
					$ref: '#/components/schemas/CreatePostRequest',
				}),
				responses: {
					201: {
						description: 'The created post',
						content: {
							'application/json': {
								schema: {
									type: 'object',
									properties: { data: { $ref: '#/components/schemas/Post' } },
								},
							},
						},
					},
					400: errorResponse('Validation error'),
					404: errorResponse('Publication not found'),
					409: errorResponse(
						'Slug already taken, or the blog is still provisioning',
					),
					502: errorResponse(
						'The CMS rejected the request or is unavailable, or the publication has no CMS record yet',
					),
				},
			},
		},

		'/publications/{id}/posts/{postId}': {
			patch: {
				operationId: 'updatePost',
				summary: 'Update a post',
				description:
					'Updates an existing post. Every field is optional; only what you send changes. Sending `markdown` re-renders the stored HTML from it. Promoting a draft to `published` stamps the current time unless you supply `publishedAt` or the post already carries one.',
				tags: ['Publications'],
				parameters: [
					{ $ref: '#/components/parameters/PublicationId' },
					{ $ref: '#/components/parameters/PostId' },
				],
				requestBody: jsonBody({
					$ref: '#/components/schemas/UpdatePostRequest',
				}),
				responses: {
					200: {
						description: 'The updated post',
						content: {
							'application/json': {
								schema: {
									type: 'object',
									properties: { data: { $ref: '#/components/schemas/Post' } },
								},
							},
						},
					},
					400: errorResponse(
						'Validation error, or no updatable fields supplied',
					),
					404: errorResponse('Publication or post not found'),
					409: errorResponse(
						'Slug already taken, or the blog is still provisioning',
					),
					502: errorResponse(
						'The CMS rejected the request or is unavailable, or the publication has no CMS record yet',
					),
				},
			},
		},

		// ── Topics ──
		'/publications/{pubId}/topics': {
			get: {
				operationId: 'listTopics',
				summary: 'List topics',
				description:
					'Lists all active and inactive topics for an owned publication, ordered by descending priority then creation time. No query parameters or request body. An empty publication returns { data: [] }. Requires the inherited Bearer hm_ API-key authentication.',
				tags: ['Topics'],
				parameters: [{ $ref: '#/components/parameters/PubId' }],
				responses: {
					200: {
						description: 'All topics, with Unix timestamps in seconds',
						content: {
							'application/json': {
								schema: {
									type: 'object',
									properties: {
										data: {
											type: 'array',
											items: { $ref: '#/components/schemas/Topic' },
										},
									},
								},
								examples: { empty: { value: { data: [] } } },
							},
						},
					},
					401: errorResponse('Missing, invalid or revoked Bearer hm_ API key'),
					404: errorResponse(
						'Publication not found or not owned: { error: "Publication not found", code: "NOT_FOUND" }',
					),
				},
			},
			post: {
				operationId: 'createTopic',
				summary: 'Create a topic',
				description:
					'Creates an active topic under an owned publication. Send an application/json object; arrays, null and primitives are rejected before resource lookup. name and description strings are trimmed. The current user tier is loaded server-side. Creation checks active-topic count: Creator allows 3; Growth and Enterprise have no topic-count limit. No query parameters. Success uses { data: topic }; missing/foreign publications return 404.',
				tags: ['Topics'],
				parameters: [{ $ref: '#/components/parameters/PubId' }],
				requestBody: {
					...jsonBody({
						type: 'object',
						required: ['name'],
						properties: {
							name: {
								type: 'string',
								minLength: 1,
								description: 'Required; must remain nonblank after trimming.',
							},
							description: {
								type: ['string', 'null'],
								description:
									'Optional. Strings are trimmed; null/omitted is stored as null.',
							},
							priority: {
								type: 'integer',
								enum: [1, 2, 3],
								default: 1,
								description:
									'1 = Normal, 2 = High, 3 = Urgent. Numeric strings and null are invalid.',
							},
						},
					}),
				},
				responses: {
					201: {
						description:
							'Topic created; isActive is true and timestamps are Unix seconds',
						content: {
							'application/json': {
								schema: {
									type: 'object',
									properties: { data: { $ref: '#/components/schemas/Topic' } },
								},
							},
						},
					},
					400: errorResponse(
						'INVALID_JSON for malformed/missing JSON; VALIDATION_ERROR for a non-object body, missing/blank name, wrong field types, or priority outside 1/2/3. Examples: { error: "Request body must be an object", code: "VALIDATION_ERROR" }; { error: "priority must be 1, 2, or 3", code: "VALIDATION_ERROR" }',
					),
					401: errorResponse('Missing, invalid or revoked Bearer hm_ API key'),
					403: {
						...quotaErrorResponse,
						description:
							'Active-topic creation quota exceeded. Returns error, code QUOTA_EXCEEDED, limit, current, and upgradeEmail.',
						content: {
							'application/json': {
								schema: { $ref: '#/components/schemas/QuotaErrorResponse' },
								example: {
									error: 'Creator plan allows up to 3 topics per publication',
									code: 'QUOTA_EXCEEDED',
									limit: 3,
									current: 3,
									upgradeEmail: 'hello@hotmetalapp.com',
								},
							},
						},
					},
					404: errorResponse(
						'Publication not found or not owned: { error: "Publication not found", code: "NOT_FOUND" }',
					),
				},
			},
		},

		'/topics/{id}': {
			patch: {
				operationId: 'updateTopic',
				summary: 'Update a topic',
				description:
					'Updates a topic after checking ownership of its actual parent publication. Send an application/json object; {} is a valid no-op, but an absent body or non-object JSON is invalid. No query parameters. Only supplied fields change; name is trimmed and null/omitted name is a no-op. description strings are preserved as supplied and null clears the description. Returns { data: topic }. A missing topic returns Topic not found; a missing/foreign parent returns Publication not found (both NOT_FOUND).',
				tags: ['Topics'],
				parameters: [{ $ref: '#/components/parameters/TopicId' }],
				requestBody: jsonBody({
					type: 'object',
					properties: {
						name: {
							type: ['string', 'null'],
							description:
								'Optional. Strings are trimmed; null/omitted preserves the name. An empty string is accepted.',
						},
						description: {
							type: ['string', 'null'],
							description:
								'Optional. String is preserved; null clears it; omitted preserves it.',
						},
						priority: {
							type: 'integer',
							enum: [1, 2, 3],
							description:
								'Optional. 1 = Normal, 2 = High, 3 = Urgent. null and numeric strings are invalid.',
						},
						isActive: {
							type: 'boolean',
							description:
								'Optional. Whether the topic is actively scouted. Strings/numbers/null are invalid.',
						},
					},
				}),
				responses: {
					200: {
						description: 'Updated topic',
						content: {
							'application/json': {
								schema: {
									type: 'object',
									properties: { data: { $ref: '#/components/schemas/Topic' } },
								},
							},
						},
					},
					400: errorResponse(
						'INVALID_JSON for malformed/missing JSON; VALIDATION_ERROR for non-object JSON or incorrectly typed fields/priority. Example: { error: "isActive must be a boolean", code: "VALIDATION_ERROR" }',
					),
					401: errorResponse('Missing, invalid or revoked Bearer hm_ API key'),
					404: errorResponse(
						'Topic or parent publication not found/not owned. Body: { error: "Topic not found" | "Publication not found", code: "NOT_FOUND" }',
					),
				},
			},
			delete: {
				operationId: 'deleteTopic',
				summary: 'Delete a topic',
				description:
					'Deletes a topic after verifying its actual parent publication belongs to the user. No query parameters or request body. Returns { data: { deleted: true } }. A missing topic returns Topic not found; a missing/foreign parent returns Publication not found (both NOT_FOUND).',
				tags: ['Topics'],
				parameters: [{ $ref: '#/components/parameters/TopicId' }],
				responses: {
					200: {
						description: 'Deleted',
						content: {
							'application/json': {
								schema: {
									type: 'object',
									properties: {
										data: { $ref: '#/components/schemas/DeletedResponse' },
									},
								},
								example: { data: { deleted: true } },
							},
						},
					},
					401: errorResponse('Missing, invalid or revoked Bearer hm_ API key'),
					404: errorResponse(
						'Topic or parent publication not found/not owned. Body: { error: "Topic not found" | "Publication not found", code: "NOT_FOUND" }',
					),
				},
			},
		},

		// ── Ideas ──
		'/publications/{pubId}/ideas': {
			get: {
				operationId: 'listIdeas',
				summary: 'List ideas',
				description:
					'Returns ideas for a publication, optionally filtered by status.',
				tags: ['Ideas'],
				parameters: [
					{ $ref: '#/components/parameters/PubId' },
					{
						name: 'status',
						in: 'query',
						schema: { $ref: '#/components/schemas/IdeaStatus' },
						description: 'Filter by idea status',
					},
				],
				responses: {
					200: {
						description: 'Array of ideas',
						content: {
							'application/json': {
								schema: {
									type: 'object',
									properties: {
										data: {
											type: 'array',
											items: { $ref: '#/components/schemas/Idea' },
										},
									},
								},
							},
						},
					},
					400: errorResponse('Invalid status filter'),
					404: errorResponse('Publication not found'),
				},
			},
		},

		'/ideas/{id}': {
			get: {
				operationId: 'getIdea',
				summary: 'Get an idea',
				tags: ['Ideas'],
				parameters: [
					{
						name: 'id',
						in: 'path',
						required: true,
						schema: { type: 'string', format: 'uuid' },
					},
				],
				responses: {
					200: {
						description: 'Idea details',
						content: {
							'application/json': {
								schema: {
									type: 'object',
									properties: { data: { $ref: '#/components/schemas/Idea' } },
								},
							},
						},
					},
					404: errorResponse('Idea not found'),
				},
			},
		},

		// ── Styles ──
		'/styles': {
			get: {
				operationId: 'listStyles',
				summary: 'List writing styles',
				description:
					"Returns all writing styles available to the user: custom styles they've created plus prebuilt system styles.",
				tags: ['Styles'],
				responses: {
					200: {
						description: 'Array of writing styles',
						content: {
							'application/json': {
								schema: {
									type: 'object',
									properties: {
										data: {
											type: 'array',
											items: { $ref: '#/components/schemas/WritingStyle' },
										},
									},
								},
							},
						},
					},
				},
			},
		},

		// ── Draft generation ──
		'/publications/{id}/drafts/generate': {
			post: {
				operationId: 'generateDraft',
				summary: 'Generate a draft',
				description:
					'Instructs the AI writer agent to generate a draft for the publication. Without `webhookUrl` the call blocks until the draft is ready (synchronous). With `webhookUrl` the call durably submits to a Workflow, returns 202 immediately and delivers the result via webhook. Supply idempotencyKey for safe retries; callback retries never repeat generation.',
				tags: ['Drafts'],
				parameters: [{ $ref: '#/components/parameters/PublicationId' }],
				requestBody: jsonBody({
					type: 'object',
					required: ['title', 'instructions'],
					properties: {
						title: {
							type: 'string',
							description: 'Working title for the draft',
						},
						instructions: {
							type: 'string',
							description: 'Detailed writing instructions for the AI agent',
						},
						styleId: {
							type: 'string',
							format: 'uuid',
							description: 'Writing style to use (from GET /styles)',
						},
						autoPublish: {
							type: 'boolean',
							default: false,
							description:
								'If true, publish the draft to CMS automatically on completion',
						},
						idempotencyKey: {
							type: 'string',
							minLength: 1,
							maxLength: 200,
							description:
								'Optional asynchronous request key. Reuse with identical input to recover the same handle; different input returns 409. Omission creates a fresh key. Synchronous mode does not reserve it.',
						},
						webhookUrl: {
							type: 'string',
							format: 'uri',
							description:
								'HTTPS URL to receive the result asynchronously. Must not point to private/internal addresses.',
						},
					},
				}),
				responses: {
					200: {
						description: 'Draft generated (synchronous mode)',
						content: {
							'application/json': {
								schema: {
									type: 'object',
									properties: {
										data: { $ref: '#/components/schemas/GenerationResult' },
									},
								},
							},
						},
					},
					202: {
						description:
							'Generation started (asynchronous mode with webhookUrl)',
						content: {
							'application/json': {
								schema: {
									type: 'object',
									properties: {
										data: {
											type: 'object',
											properties: {
												sessionId: { type: 'string', format: 'uuid' },
												status: { type: 'string', example: 'generating' },
											},
										},
									},
								},
							},
						},
					},
					400: errorResponse(
						'Validation error (missing fields, bad webhook URL)',
					),
					403: quotaErrorResponse,
					404: errorResponse('Publication not found'),
					500: errorResponse('Draft generation failed'),
				},
			},
		},

		// ── Sessions ──
		'/sessions/{id}': {
			get: {
				operationId: 'getSession',
				summary: 'Get session status',
				description:
					'Returns session status and a summary of the current draft.',
				tags: ['Sessions'],
				parameters: [{ $ref: '#/components/parameters/SessionId' }],
				responses: {
					200: {
						description: 'Session with draft summary',
						content: {
							'application/json': {
								schema: {
									type: 'object',
									properties: {
										data: { $ref: '#/components/schemas/Session' },
									},
								},
							},
						},
					},
					404: errorResponse('Session not found'),
				},
			},
		},

		'/sessions/{id}/drafts/{version}': {
			get: {
				operationId: 'getDraftVersion',
				summary: 'Get a draft version',
				description: 'Returns the full content of a specific draft version.',
				tags: ['Sessions'],
				parameters: [
					{ $ref: '#/components/parameters/SessionId' },
					{
						name: 'version',
						in: 'path',
						required: true,
						schema: { type: 'integer', minimum: 1 },
						description: 'Draft version number',
					},
				],
				responses: {
					200: {
						description: 'Draft content',
						content: {
							'application/json': {
								schema: {
									type: 'object',
									properties: { data: { $ref: '#/components/schemas/Draft' } },
								},
							},
						},
					},
					400: errorResponse('Invalid version number'),
					404: errorResponse('Session or draft version not found'),
				},
			},
		},

		// ── Publish ──
		'/sessions/{id}/publish': {
			post: {
				operationId: 'publishDraft',
				summary: 'Publish a draft',
				description:
					'Publishes the session draft to the CMS and optionally shares to LinkedIn and/or Twitter.',
				tags: ['Publishing'],
				parameters: [{ $ref: '#/components/parameters/SessionId' }],
				requestBody: jsonBody(
					{
						type: 'object',
						properties: {
							publicationId: { type: 'string', format: 'uuid', description: 'Destination publication; defaults to the session publication. Required when the session is unassigned.' },
							slug: {
								type: 'string',
								description: 'URL slug for the published post',
							},
							author: { type: 'string', description: 'Author name override' },
							tags: { type: 'string', description: 'Comma-separated tags' },
							excerpt: {
								type: 'string',
								description: 'Custom excerpt / meta description',
							},
							draftVersion: {
								type: 'integer',
								minimum: 1,
								description:
									'Specific draft version to publish (defaults to latest)',
							},
							publishToLinkedIn: { type: 'boolean', default: false },
							publishToTwitter: { type: 'boolean', default: false },
							tweetText: {
								type: 'string',
								maxLength: 256,
								description:
									'Custom tweet text (max ~256 chars to leave room for link)',
							},
							linkedInText: {
								type: 'string',
								maxLength: 3000,
								description: 'Custom LinkedIn post text',
							},
						},
					},
					false,
				),
				responses: {
					200: {
						description: 'Published successfully',
						content: {
							'application/json': {
								schema: {
									type: 'object',
									properties: {
										data: { $ref: '#/components/schemas/PublishResult' },
									},
								},
							},
						},
					},
					400: errorResponse('Validation error (tweet text too long)'),
					403: quotaErrorResponse,
					404: errorResponse('Session not found'),
					500: errorResponse('Publish failed'),
				},
			},
		},

		// ── Scout ──
		'/publications/{id}/scout/run': {
			post: {
				operationId: 'runScout',
				summary: 'Trigger content scout',
				description:
					'Triggers the content scout to find new content ideas for the publication. Runs asynchronously. Scout completion webhooks are unsupported; query ideas after submission.',
				tags: ['Scout'],
				parameters: [{ $ref: '#/components/parameters/PublicationId' }],
				requestBody: jsonBody(
					{
						type: 'object',
						properties: {
							webhookUrl: {
								type: 'string',
								format: 'uri',
								description:
								'Legacy accepted/validated field; scout completion callbacks are unsupported. Omit it.',
							},
						},
					},
					false,
				),
				responses: {
					200: {
						description: 'Scout run queued',
						content: {
							'application/json': {
								schema: {
									type: 'object',
									properties: {
										data: {
											type: 'object',
											properties: {
												queued: { type: 'boolean', example: true },
											},
										},
									},
								},
							},
						},
					},
					400: errorResponse('Invalid webhook URL'),
					404: errorResponse('Publication not found'),
					502: errorResponse('Scout service returned error'),
					503: errorResponse('Scout service unavailable'),
				},
			},
		},

		// ── Cold emails ──
		'/cold-email-reviews': {
			post: {
				operationId: 'reviewColdEmail',
				summary: 'Review a cold email',
				description: 'Starts a Cold Email Council review: six expert reviewers read the email independently, then the Council settles their disagreements. Returns at once. The review takes 30 to 60 seconds; poll it about every 10 seconds. Nothing is sent to anyone. The same request within ten minutes returns the same review.',
				tags: ['Cold emails'],
				requestBody: jsonBody({
					type: 'object',
					required: ['body'],
					properties: {
						body: {
							type: 'string',
							description: 'The email as written, without the subject',
							minLength: 1,
							maxLength: 6000,
						},
						subject: { type: 'string', maxLength: 300 },
						rewrite: {
							type: 'boolean',
							default: false,
							description: 'Also return a rewritten email from the Council and from each reviewer',
						},
						offer: { type: 'string', description: 'What the sender offers', maxLength: 4000 },
						aboutRecipient: {
							type: 'string',
							description: 'What is known about the recipient. Only facts: the Council treats them as true',
							maxLength: 4000,
						},
						goal: { type: 'string', description: 'What the email should lead to', maxLength: 1500 },
						emailType: { type: 'string', enum: ['first', 'follow_up', 'reply'] },
						instructions: {
							type: 'string',
							description: 'What to keep, avoid or respect, such as tone or length',
							maxLength: 4000,
						},
					},
				}),
				responses: {
					202: {
						description: 'Review started',
						content: {
							'application/json': {
								schema: {
									type: 'object',
									properties: {
										data: {
											type: 'object',
											properties: {
												reviewId: { type: 'string' },
												status: { type: 'string', enum: ['working'] },
												url: {
													type: 'string',
													description: 'The email and the same result as a page. Anyone with the link can read it',
													format: 'uri',
												},
											},
										},
									},
								},
							},
						},
					},
					400: errorResponse('Missing or invalid field'),
					413: errorResponse('The email and its context are too long together'),
					429: errorResponse('Daily limit reached'),
					503: errorResponse("The Council is unavailable or today's budget is used"),
				},
			},
		},
		'/cold-email-reviews/{id}': {
			get: {
				operationId: 'getColdEmailReview',
				summary: 'Get a cold email review',
				description: "The combined Council result and each reviewer's own result. Results are null while `status` is `working`. Only the account that started the review can read it here. The reviewers are AI adaptations of published advice, not the people themselves.",
				tags: ['Cold emails'],
				parameters: [
					{
						name: 'id',
						in: 'path',
						required: true,
						description: 'The `reviewId`',
						schema: { type: 'string' },
					},
				],
				responses: {
					200: {
						description: 'The review',
						content: {
							'application/json': {
								schema: {
									type: 'object',
									properties: {
										data: {
											type: 'object',
											properties: {
												reviewId: { type: 'string' },
												status: { type: 'string', enum: ['working', 'done', 'failed'] },
												url: {
													type: 'string',
													description: 'The email and the same result as a page. Anyone with the link can read it',
													format: 'uri',
												},
												score: {
													type: ['integer', 'null'],
													minimum: 0,
													maximum: 100,
													description: "The plain average of the reviewers' scores against the rulebooks. Not a predicted reply rate",
												},
												council: {
													type: 'object',
													description: 'The combined result. `result` is null until the review is finished, or if the Council failed',
													properties: {
														status: { type: 'string', enum: ['waiting', 'working', 'done', 'failed'] },
														result: {
															type: ['object', 'null'],
															properties: {
																verdict: { type: 'string' },
																changeLevel: { type: 'string', enum: ['none', 'light', 'substantial'] },
																strengths: { type: 'array', items: { type: 'string' } },
																priorityChanges: {
																	type: 'array',
																	items: {
																		type: 'object',
																		properties: {
																			priority: { type: 'string', enum: ['high', 'medium', 'low'] },
																			title: { type: 'string' },
																			excerpt: { type: 'string' },
																			reason: { type: 'string' },
																			suggestion: { type: 'string' },
																			action: {
																				type: 'string',
																				description: '`replace` the excerpt, `cut` it, or `ask`: the sender has to supply a fact',
																				enum: ['replace', 'cut', 'ask'],
																			},
																			replacement: { type: 'string' },
																		},
																	},
																},
																tradeoffs: {
																	type: 'array',
																	items: {
																		type: 'object',
																		description: 'Where the reviewers disagreed, and what the Council decided',
																		properties: {
																			issue: { type: 'string' },
																			positions: {
																				type: 'array',
																				items: {
																					type: 'object',
																					properties: {
																						reviewer: { type: 'string' },
																						view: { type: 'string' },
																					},
																				},
																			},
																			decision: { type: 'string' },
																			reason: { type: 'string' },
																		},
																	},
																},
																missingContext: { type: 'array', items: { type: 'string' } },
																criticalFlags: { type: 'array', items: { type: 'string' } },
																alternativeSubjects: { type: 'array', items: { type: 'string' } },
																verifyBeforeSending: { type: 'array', items: { type: 'string' } },
																rewrite: {
																	type: ['object', 'null'],
																	description: 'Null unless a rewrite was asked for. Text in [square brackets] is a fact the sender must fill in',
																	properties: {
																		subject: { type: 'string' },
																		body: { type: 'string' },
																		changes: {
																			type: 'array',
																			items: {
																				type: 'object',
																				properties: { change: { type: 'string' }, why: { type: 'string' } },
																			},
																		},
																	},
																},
															},
														},
													},
												},
												reviewers: {
													type: 'array',
													items: {
														type: 'object',
														description: "One reviewer's own result. `result` is null until the review is finished, or if this reviewer failed",
														properties: {
															id: { type: 'string' },
															name: { type: 'string' },
															lens: { type: 'string', description: 'What this reviewer looks at' },
															status: { type: 'string', enum: ['waiting', 'working', 'done', 'failed'] },
															score: { type: ['integer', 'null'], minimum: 0, maximum: 100 },
															result: {
																type: ['object', 'null'],
																properties: {
																	assessment: { type: 'string' },
																	strengths: { type: 'array', items: { type: 'string' } },
																	findings: {
																		type: 'array',
																		items: {
																			type: 'object',
																			properties: {
																				severity: { type: 'string', enum: ['high', 'medium', 'low'] },
																				excerpt: {
																					type: 'string',
																					description: 'The words in the email it is about; empty for the whole email',
																				},
																				reason: { type: 'string' },
																				suggestion: { type: 'string' },
																				action: {
																					type: 'string',
																					description: '`replace` the excerpt, `cut` it, or `ask`: the sender has to supply a fact',
																					enum: ['replace', 'cut', 'ask'],
																				},
																				replacement: { type: 'string' },
																			},
																		},
																	},
																	missingContext: { type: 'array', items: { type: 'string' } },
																	criticalFlags: { type: 'array', items: { type: 'string' } },
																	rewrite: {
																		type: ['object', 'null'],
																		description: 'Null unless a rewrite was asked for',
																		properties: {
																			subject: { type: 'string' },
																			body: { type: 'string' },
																			approach: { type: 'string' },
																			assumptions: { type: 'array', items: { type: 'string' } },
																		},
																	},
																},
															},
														},
													},
												},
											},
										},
									},
								},
							},
						},
					},
					404: errorResponse('Review not found'),
					503: errorResponse('The Council is unavailable'),
				},
			},
		},
	},

	// ── Components ─────────────────────────────────────────────────────────

	components: {
		securitySchemes: {
			apiKeyAuth: {
				type: 'http',
				scheme: 'bearer',
				description:
					'API key token starting with `hm_`. Get yours from the Hot Metal dashboard.',
			},
		},

		parameters: {
			PublicationId: {
				name: 'id',
				in: 'path',
				required: true,
				schema: { type: 'string', format: 'uuid' },
				description: 'Publication ID',
			},
			PubId: {
				name: 'pubId',
				in: 'path',
				required: true,
				schema: { type: 'string', format: 'uuid' },
				description: 'Publication ID',
			},
			TopicId: {
				name: 'id',
				in: 'path',
				required: true,
				schema: { type: 'string', format: 'uuid' },
				description: 'Topic ID',
			},
			PostId: {
				name: 'postId',
				in: 'path',
				required: true,
				schema: { type: 'string' },
				description:
					'CMS post ID (the `id` returned by listPosts / createPost)',
			},
			SessionId: {
				name: 'id',
				in: 'path',
				required: true,
				schema: { type: 'string', format: 'uuid' },
				description: 'Session ID',
			},
		},

		schemas: {
			// ── Enums ──
			AutoPublishMode: {
				type: 'string',
				enum: ['ideas-only', 'draft', 'full-auto'],
				description:
					'`ideas-only` — scout generates ideas only; `draft` — auto-generate drafts for review; `full-auto` — generate and publish automatically',
			},
			IdeaStatus: {
				type: 'string',
				enum: ['new', 'reviewed', 'promoted', 'dismissed'],
			},
			TopicPriority: {
				type: 'integer',
				enum: [1, 2, 3],
				description:
					'1 = Normal, 2 = High, 3 = Urgent; lists order higher priority first',
			},

			// ── Composite types ──
			ScoutSchedule: {
				oneOf: [
					{
						type: 'object',
						required: ['type', 'hour'],
						properties: {
							type: { type: 'string', const: 'daily' },
							hour: { type: 'integer', minimum: 0, maximum: 23 },
						},
						description: 'Run daily at a specific hour (UTC)',
					},
					{
						type: 'object',
						required: ['type', 'count'],
						properties: {
							type: { type: 'string', const: 'times_per_day' },
							count: { type: 'integer', minimum: 2, maximum: 6 },
						},
						description: 'Run N times per day, evenly spaced',
					},
					{
						type: 'object',
						required: ['type', 'days', 'hour'],
						properties: {
							type: { type: 'string', const: 'every_n_days' },
							days: { type: 'integer', minimum: 2, maximum: 7 },
							hour: { type: 'integer', minimum: 0, maximum: 23 },
						},
						description: 'Run every N days at a specific hour (UTC)',
					},
				],
			},

			// ── Resource schemas ──
			User: {
				type: 'object',
				properties: {
					id: { type: 'string' },
					email: { type: 'string', format: 'email' },
					name: { type: 'string' },
					tier: {
						type: 'string',
						description: 'User plan tier (e.g. free, pro)',
					},
				},
			},

			Publication: {
				type: 'object',
				properties: {
					id: { type: 'string', format: 'uuid' },
					userId: { type: 'string' },
					name: { type: 'string' },
					slug: { type: 'string' },
					description: { type: ['string', 'null'] },
					writingTone: { type: ['string', 'null'] },
					defaultAuthor: { type: 'string' },
					autoPublishMode: { $ref: '#/components/schemas/AutoPublishMode' },
					cadencePostsPerWeek: { type: 'integer' },
					scoutSchedule: { $ref: '#/components/schemas/ScoutSchedule' },
					timezone: { type: 'string' },
					nextScoutAt: {
						type: ['integer', 'null'],
						description:
							'Unix timestamp of the next scheduled scout run; null when automation is paused',
					},
					scoutEnabled: {
						type: 'boolean',
						description:
							'Whether automated scouting is enabled. When false, the scout never runs on its schedule.',
					},
					cmsPublicationId: { type: ['string', 'null'], format: 'uuid' },
					styleId: { type: ['string', 'null'], format: 'uuid' },
					templateId: { type: 'string' },
					tagline: { type: ['string', 'null'] },
					logoUrl: { type: ['string', 'null'] },
					headerImageUrl: { type: ['string', 'null'] },
					accentColor: { type: ['string', 'null'] },
					socialLinks: { type: ['object', 'null'] },
					feedFullEnabled: { type: 'boolean' },
					feedPartialEnabled: { type: 'boolean' },
					commentsEnabled: { type: 'boolean' },
					writerImagesEnabled: { type: 'boolean' },
					commentsModeration: {
						type: 'string',
						enum: ['auto-approve', 'pre-approve'],
					},
					customDomain: { type: ['string', 'null'] },
					metaDescription: { type: ['string', 'null'] },
					createdAt: { type: 'integer', description: 'Unix timestamp' },
					updatedAt: { type: 'integer', description: 'Unix timestamp' },
				},
			},

			PublicationWithTopics: {
				allOf: [
					{ $ref: '#/components/schemas/Publication' },
					{
						type: 'object',
						properties: {
							topics: {
								type: 'array',
								items: { $ref: '#/components/schemas/Topic' },
							},
						},
					},
				],
			},

			Topic: {
				type: 'object',
				properties: {
					id: { type: 'string', format: 'uuid' },
					publicationId: { type: 'string', format: 'uuid' },
					name: { type: 'string' },
					description: { type: ['string', 'null'] },
					priority: { $ref: '#/components/schemas/TopicPriority' },
					isActive: { type: 'boolean' },
					createdAt: { type: 'integer', description: 'Unix timestamp' },
					updatedAt: { type: 'integer', description: 'Unix timestamp' },
				},
			},

			Idea: {
				type: 'object',
				properties: {
					id: { type: 'string', format: 'uuid' },
					publicationId: { type: 'string', format: 'uuid' },
					topicId: { type: ['string', 'null'], format: 'uuid' },
					title: { type: 'string' },
					angle: { type: 'string' },
					summary: { type: 'string' },
					sources: {
						type: ['array', 'null'],
						items: {
							type: 'object',
							properties: {
								url: { type: 'string', format: 'uri' },
								title: { type: 'string' },
								snippet: { type: 'string' },
								publishedAt: { type: 'string', format: 'date-time' },
							},
						},
					},
					status: { $ref: '#/components/schemas/IdeaStatus' },
					sessionId: { type: ['string', 'null'], format: 'uuid' },
					relevanceScore: { type: ['number', 'null'] },
					createdAt: { type: 'integer', description: 'Unix timestamp' },
					updatedAt: { type: 'integer', description: 'Unix timestamp' },
				},
			},

			WritingStyle: {
				type: 'object',
				properties: {
					id: { type: 'string', format: 'uuid' },
					userId: {
						type: ['string', 'null'],
						description: 'null for prebuilt system styles',
					},
					name: { type: 'string' },
					description: { type: ['string', 'null'] },
					systemPrompt: { type: 'string' },
					isPrebuilt: { type: 'boolean' },
					createdAt: { type: 'integer' },
					updatedAt: { type: 'integer' },
				},
				description:
					"Writing styles control the AI writer's tone and voice. Includes both user-created and prebuilt system styles.",
			},

			Post: {
				type: 'object',
				properties: {
					id: { type: 'string' },
					title: { type: 'string' },
					slug: { type: 'string' },
					status: { type: 'string' },
					createdAt: { type: 'integer' },
					updatedAt: { type: 'integer' },
				},
			},

			Citation: {
				type: 'object',
				required: ['url', 'title'],
				properties: {
					url: { type: 'string', format: 'uri' },
					title: { type: 'string' },
					publisher: { type: 'string' },
					accessedAt: { type: 'string' },
					excerpt: { type: 'string', maxLength: 5000 },
				},
			},

			CreatePostRequest: {
				type: 'object',
				required: ['title', 'markdown'],
				properties: {
					title: { type: 'string', maxLength: 500, description: 'Post title.' },
					markdown: {
						type: 'string',
						maxLength: 500000,
						description: 'Post body in Markdown. Rendered to HTML on write.',
					},
					slug: {
						type: 'string',
						description:
							'URL slug. Defaults to a slugified title. Lowercase alphanumeric words separated by single dashes.',
					},
					status: {
						type: 'string',
						enum: ['draft', 'published'],
						default: 'published',
						description:
							'Richer internal statuses belong to the drafting and scout flows.',
					},
					publishedAt: {
						type: 'string',
						format: 'date-time',
						description:
							'ISO 8601 publish date. Defaults to now for a published post; ignored for a draft. Set it to preserve the original date when importing existing content.',
					},
					author: {
						type: 'string',
						description: "Defaults to the publication's default author.",
					},
					subtitle: { type: 'string', maxLength: 5000 },
					hook: { type: 'string', maxLength: 5000 },
					excerpt: { type: 'string', maxLength: 5000 },
					tags: {
						type: 'string',
						maxLength: 5000,
						description: 'Comma-separated tags.',
					},
					topics: {
						type: 'string',
						maxLength: 5000,
						description: 'Comma-separated topics.',
					},
					featuredImage: { type: 'string', format: 'uri', maxLength: 5000 },
					seoTitle: { type: 'string', maxLength: 5000 },
					seoDescription: { type: 'string', maxLength: 5000 },
					canonicalUrl: { type: 'string', format: 'uri', maxLength: 5000 },
					ogImage: { type: 'string', format: 'uri', maxLength: 5000 },
					citations: {
						type: 'array',
						maxItems: 200,
						items: { $ref: '#/components/schemas/Citation' },
					},
				},
			},

			UpdatePostRequest: {
				type: 'object',
				description:
					'All fields optional — only what you send changes. At least one is required.',
				properties: {
					title: { type: 'string', maxLength: 500 },
					markdown: {
						type: 'string',
						maxLength: 500000,
						description: 'Replaces the body and re-renders the stored HTML.',
					},
					slug: { type: 'string' },
					status: { type: 'string', enum: ['draft', 'published'] },
					publishedAt: { type: 'string', format: 'date-time' },
					author: { type: 'string' },
					subtitle: { type: 'string', maxLength: 5000 },
					hook: { type: 'string', maxLength: 5000 },
					excerpt: { type: 'string', maxLength: 5000 },
					tags: { type: 'string', maxLength: 5000 },
					topics: { type: 'string', maxLength: 5000 },
					featuredImage: { type: 'string', format: 'uri', maxLength: 5000 },
					seoTitle: { type: 'string', maxLength: 5000 },
					seoDescription: { type: 'string', maxLength: 5000 },
					canonicalUrl: { type: 'string', format: 'uri', maxLength: 5000 },
					ogImage: { type: 'string', format: 'uri', maxLength: 5000 },
					citations: {
						type: 'array',
						maxItems: 200,
						items: { $ref: '#/components/schemas/Citation' },
					},
				},
			},

			Draft: {
				type: 'object',
				properties: {
					version: { type: 'integer' },
					title: { type: ['string', 'null'] },
					content: { type: 'string', description: 'HTML content' },
					wordCount: { type: 'integer' },
					isFinal: { type: 'boolean' },
					createdAt: { type: 'integer' },
				},
			},

			Session: {
				type: 'object',
				properties: {
					id: { type: 'string', format: 'uuid' },
					title: { type: ['string', 'null'] },
					status: { type: 'string', enum: ['active', 'completed', 'archived'] },
					publicationId: { type: ['string', 'null'], format: 'uuid' },
					cmsPostId: { type: ['string', 'null'] },
					currentDraftVersion: { type: 'integer' },
					currentDraft: {
						type: ['object', 'null'],
						properties: {
							id: { type: 'string' },
							version: { type: 'integer' },
							title: { type: ['string', 'null'] },
							wordCount: { type: 'integer' },
							createdAt: { type: 'integer' },
						},
						description: 'Summary of the latest draft (null if unavailable)',
					},
					createdAt: { type: 'integer' },
					updatedAt: { type: 'integer' },
				},
			},

			GenerationResult: {
				type: 'object',
				properties: {
					sessionId: { type: 'string', format: 'uuid' },
					draft: {
						type: 'object',
						properties: {
							version: { type: 'integer' },
							title: { type: ['string', 'null'] },
							content: { type: 'string' },
							wordCount: { type: 'integer' },
						},
					},
					status: { type: 'string', example: 'draft_ready' },
				},
			},

			PublishResult: {
				type: 'object',
				properties: {
					postId: { type: 'string' },
					slug: { type: 'string' },
					url: { type: 'string', format: 'uri' },
					social: {
						type: 'object',
						properties: {
							linkedin: {
								type: 'object',
								properties: {
									success: { type: 'boolean' },
									error: { type: 'string' },
								},
							},
							twitter: {
								type: 'object',
								properties: {
									success: { type: 'boolean' },
									error: { type: 'string' },
								},
							},
						},
					},
				},
			},

			// ── Error schemas ──
			ErrorResponse: {
				type: 'object',
				required: ['error', 'code'],
				properties: {
					error: {
						type: 'string',
						description: 'Human-readable error message',
					},
					code: {
						type: 'string',
						description: 'Machine-readable error code',
						enum: [
							'NOT_FOUND',
							'VALIDATION_ERROR',
							'FORBIDDEN',
							'QUOTA_EXCEEDED',
							'INVALID_JSON',
							'GENERATION_FAILED',
							'PUBLISH_FAILED',
							'SERVICE_UNAVAILABLE',
							'BAD_GATEWAY',
							'INTERNAL_ERROR',
						],
					},
				},
			},

			QuotaErrorResponse: {
				allOf: [
					{ $ref: '#/components/schemas/ErrorResponse' },
					{
						type: 'object',
						properties: {
							limit: {
								type: 'integer',
								description: 'Maximum allowed by current plan',
							},
							current: { type: 'integer', description: 'Current usage count' },
							upgradeEmail: {
								type: 'string',
								format: 'email',
								description: 'Contact email to upgrade plan',
							},
						},
					},
				],
			},

			DeletedResponse: {
				type: 'object',
				properties: {
					deleted: { type: 'boolean', example: true },
				},
			},

			// ── Webhook payload ──
			WebhookPayload: {
				type: 'object',
				description:
					"Payload delivered to webhook URLs. The X-HotMetal-Signature header is the HMAC-SHA256 of the raw body (lowercase hex), keyed with the account's webhook signing secret (whsec_..., shown and rotated in Settings > API keys).",
				properties: {
					event: {
						type: 'string',
						enum: [
							'draft.ready',
							'draft.published',
							'draft.failed',
						],
					},
					sessionId: { type: 'string', format: 'uuid' },
					publicationId: { type: 'string', format: 'uuid' },
					data: {
						type: 'object',
						description: 'Event-specific payload (draft content, etc.)',
					},
					error: {
						type: 'string',
						description: 'Error message (only on failure events)',
					},
					timestamp: { type: 'string', format: 'date-time' },
				},
			},
		},
	},
}
