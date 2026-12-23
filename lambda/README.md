# lambda: the chatbot and the view counter

Answers `POST /api/chat` (the assistant) and `GET /api/views` (the numbers in
Contact). DECISIONS.md #11, #12, #20, #29, #50, #62, #63; ADR-0003, ADR-0004,
ADR-0006.

| | |
|---|---|
| Runtime | Node 22, arm64, 512 MB, 29s timeout |
| Surface | Lambda Function URL, `AWS_IAM` auth, reachable only via CloudFront OAC |
| Model | Claude Haiku 4.5 **via Amazon Bedrock**, 400-token replies, cache point after the system prompt |
| Knowledge | `corpus.json` from the site bucket, kept in memory, read again after 10 minutes |
| Spending stop | 100 model calls per UTC day, from everyone together |
| Limits | 10 questions per clock hour per address (IPv6: per /64, and 30 per /48), 12 turns, 1,000 characters per question, 64 kB per request |
| Answer cache | First questions only, exact match after normalisation, complete answers only, 7 days (#50) |
| Logs | CloudWatch, 30-day retention. Questions are logged without emails and phone numbers; addresses never are |

## Settings

All come from Terraform. The function does not start without the first four, so
a missing one is a failed deploy. An empty salt would otherwise produce
signatures that anyone can compute.

`STATE_TABLE`, `CORPUS_BUCKET`, `IP_HASH_SALT`, `BEDROCK_MODEL_ID`, and
`CORPUS_KEY` (default `corpus.json`).

## Tests

```bash
node scripts/lambda/logic-test.mjs
```

From the repository root. No AWS access, network or `npm install` needed: it
runs the real `index.mjs` with stand-ins for the AWS SDK.

## Rows in the table

| Key | Holds | Expires |
|---|---|---|
| `spend#<UTC date>` | model calls that day | end of the day |
| `rate#<end of the hour>#<address hash>` | questions that hour | end of the hour |
| `ans#<version>#<question hash>` | a cached answer | 7 days |
| `vseen#<address hash>` | last counted view | 1 hour |
| `views#live`, `views#total` | who is reading now, all views | 1 day, never |

DynamoDB can take days to delete an expired row. The code never waits for that:
the period is part of the key, or the time is compared.

`<version>` is a hash of the model id and the whole system prompt, corpus
included. A new fact, rule or model makes every old answer unreachable.

## The API

An answer is `{ reply, sig, remaining }`. A stop is `{ reply, done: true, reason }`
with reason `rate_limited`, `budget`, `turn_cap` or `unavailable`. A 4xx is
`{ error, reply }`, plus `done` and `reason: "turn_cap"` when only a new
conversation helps. `reply` is always a sentence that can be shown as it is.

The browser keeps the conversation and posts it back: question, answer,
question. Each answer goes back with its `sig`, which covers that answer and
every turn before it. The server can therefore tell from the posted history
alone that it gave exactly these answers in exactly this conversation (#63).

## Failure modes

A failure ends in a written reply that points at Luis's email, never in a broken
widget (#12). When the limits cannot be checked, the function refuses to call
the model. Every AWS call has a time limit that includes its one retry, and
together they fit inside the 29 seconds.

## Deploying

`.github/workflows/lambda.yml`, on pushes touching `lambda/**`. Terraform owns
the function's *existence and configuration*; this workflow owns its *code*.
That split is why `aws_lambda_function.chat` carries
`ignore_changes = [filename, source_code_hash]`: without it, every
`terraform apply` would roll the code back to the placeholder.

The deploy role can call `UpdateFunctionCode` on this one function and nothing
else. Notably it cannot call `UpdateFunctionConfiguration` (which could repoint
`CORPUS_BUCKET` at someone else's bucket) or `PassRole`.

## There is no API key

The model is called through Bedrock with the function's own execution role
(DECISIONS.md #49), so this stack holds no model credential at all: nothing to
create, rotate, or leak. The IAM grant is one `bedrock:InvokeModel` bound to a
single model id.

**It must be invoked through an inference profile.** In ap-southeast-1 the
foundation model reports `inferenceTypesSupported: ["INFERENCE_PROFILE"]`, so
passing the bare model id fails validation with an error that does not say why:

```bash
aws bedrock list-inference-profiles --region ap-southeast-1
aws bedrock get-foundation-model --region ap-southeast-1 \
  --model-identifier anthropic.claude-haiku-4-5-20251001-v1:0 \
  --query 'modelDetails.inferenceTypesSupported'
```

Both ids are Terraform variables (`bedrock_model_id`,
`bedrock_foundation_model_id`). The IAM policy needs both: the call names the
profile, the profile routes to the model, and Bedrock authorises each
separately. Allowing only the profile fails at invoke time with an
access-denied naming the *model*, which reads like a model-access problem
rather than a policy one.

## Reading the logs

Each answered question is one JSON line with `event: "chat"`: the question,
whether it was a cache hit (`cached`), turn count and latency, and for a model
call the tokens, the stop reason and `calls_today`. Hit rate is `cached: true`
over all of them. `budget_reached` means the spending stop is active, and
`forged_turn` a history this service did not sign.

```bash
aws logs tail /aws/lambda/joaqs-online-chat --follow --region ap-southeast-1
```
