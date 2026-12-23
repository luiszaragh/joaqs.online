/**
 * Every drawing on the site, as data. components/Diagram.astro draws them.
 *
 * A block carries the note that explains it, so a drawing cannot gain a box
 * that nobody has explained. Two pages may use the same drawing (the
 * production stack does), so they cannot disagree about it.
 *
 * Notes come from the page they stand on, infra/, the workflows and
 * DECISIONS.md. When one of those changes, change the note with it.
 */

export interface Block {
  id: string;
  label: string;
  /** Short lines under the label. */
  lines?: readonly string[];
  /** x, y, width, height on the drawing. At least 44 high, for a thumb. */
  at: readonly [number, number, number, number];
  /** One or two plain sentences: what it is, what it does here, why. */
  note: string;
  /** Gold at rest. At most one per drawing. */
  key?: boolean;
  /** Has no line of its own because it concerns every block. */
  watchesAll?: boolean;
}

export interface Wire {
  from: string;
  to: string;
  /** flow has an arrowhead; cable and wireless carry traffic both ways. */
  kind?: 'flow' | 'cable' | 'wireless';
  /** Height at which a wire turns sideways. Halfway if left out. */
  bend?: number;
  label?: string;
}

/** An outline around blocks that belong together. Not a block: it has no note. */
export interface Area {
  label: string;
  at: readonly [number, number, number, number];
  labelAt: 'top' | 'bottom';
}

export interface DiagramData {
  /** The accessible name of the drawing. */
  title: string;
  /** What the drawing shows, in a sentence or two, for a screen reader. */
  desc: string;
  width: number;
  height: number;
  blocks: readonly Block[];
  wires: readonly Wire[];
  areas?: readonly Area[];
}

export const productionStack: DiagramData = {
  title: 'Production infrastructure',
  desc: 'Cloudflare DNS points at CloudFront, which sends the default path to a private S3 bucket and /api/* to a Lambda Function URL. The Lambda calls Amazon Bedrock and a DynamoDB table, and reads its corpus from S3. CloudFront writes access logs to S3, and a budget alarm watches the cost of all of it.',
  width: 632,
  height: 394,
  blocks: [
    {
      id: 'dns',
      label: 'Cloudflare DNS',
      lines: ['DNS only, in Terraform'],
      at: [218, 1, 196, 54],
      note: 'Tells browsers where this site lives, and nothing more. Its proxy stays off, because that would put a second CDN in front of CloudFront and hide the visitors from the access logs.',
    },
    {
      id: 'cloudfront',
      label: 'CloudFront',
      lines: ['HTTPS at the edge'],
      at: [218, 95, 196, 54],
      key: true,
      note: 'The one front door. It serves the pages over HTTPS and passes /api/* on to the Lambda. Its certificate has to live in us-east-1, the only region CloudFront takes one from.',
    },
    {
      id: 'budget',
      label: 'Budget alarm',
      lines: ['$10 a month, by email'],
      at: [435, 1, 196, 54],
      watchesAll: true,
      note: 'Watches the cost of everything here, which stays under a dollar a month. It writes an email through SNS at 80% of $10, or as soon as the month is forecast to go past it.',
    },
    {
      id: 'logs',
      label: 'Access logs',
      lines: ['S3, deleted after 90 days'],
      at: [435, 215, 196, 54],
      note: 'CloudFront writes down every request, and Athena reads the files when there is a question. That is the analytics: no tracking service and no cookies.',
    },
    {
      id: 'site',
      label: 'S3 bucket',
      lines: ['private, holds the site'],
      at: [1, 215, 196, 54],
      note: 'Holds the pages Astro has built, as plain files. The bucket is private and only CloudFront may read it, so nobody can go around the CDN, the certificate or the logs.',
    },
    {
      id: 'lambda',
      label: 'Lambda Function URL',
      lines: ['auth = AWS_IAM'],
      at: [218, 215, 196, 54],
      note: 'Runs the chatbot and the view counter. Two small routes do not need an API Gateway, and only requests signed by CloudFront get in.',
    },
    {
      id: 'bedrock',
      label: 'Amazon Bedrock',
      lines: ['Claude Haiku 4.5', 'global inference profile'],
      at: [1, 319, 196, 74],
      note: 'Runs the model that writes the chatbot’s answers. The Lambda calls it with its own execution role, so there is no API key to store, rotate or leak.',
    },
    {
      id: 'dynamodb',
      label: 'DynamoDB',
      lines: ['salted-hash limits, cache', 'rows expire by TTL'],
      at: [218, 319, 196, 74],
      note: 'Counts each visitor’s questions under a salted hash, never under the address itself, and keeps answers that were already given. A repeated question can then be answered without calling the model.',
    },
    {
      id: 'corpus',
      label: 'S3 corpus.json',
      lines: ['built from the site', 're-read every 10 minutes'],
      at: [435, 319, 196, 74],
      note: 'Everything the chatbot knows, written from the site’s own content at every build. A handful of documents fits in the prompt, so there is no search system to run.',
    },
  ],
  wires: [
    { from: 'dns', to: 'cloudfront' },
    { from: 'cloudfront', to: 'site', label: 'default path' },
    { from: 'cloudfront', to: 'lambda', label: '/api/*' },
    { from: 'cloudfront', to: 'logs', label: 'every request' },
    { from: 'lambda', to: 'bedrock' },
    { from: 'lambda', to: 'dynamodb' },
    { from: 'lambda', to: 'corpus' },
  ],
};

export const deployPipeline: DiagramData = {
  title: 'CI/CD pipeline',
  desc: 'Every push to main and every pull request runs ci.yml, which holds no credentials: Gitleaks over the full history, a résumé PDF text scan, the build with a link check, and the chatbot’s tests. On main, path filters start one of three workflows, site.yml, infra.yml or lambda.yml, each with its own least-privilege role over OIDC. infra.yml also waits for a person to approve before applying.',
  width: 632,
  height: 446,
  areas: [
    {
      label: 'ci.yml: every push and pull request, no credentials',
      at: [1, 1, 630, 108],
      labelAt: 'top',
    },
  ],
  blocks: [
    {
      id: 'gitleaks',
      label: 'Gitleaks',
      lines: ['full git history'],
      at: [14, 41, 142, 54],
      note: 'Looks for secrets in every commit ever made, not only in the newest files. A rule of its own also fails the build if a phone number lands in the repository.',
    },
    {
      id: 'resume',
      label: 'Résumé scan',
      lines: ['PDF text layer'],
      at: [168, 41, 142, 54],
      note: 'Reads the text inside the public résumé and fails if a phone number is in it. Gitleaks cannot see into a PDF, so the résumé needs a check of its own.',
    },
    {
      id: 'links',
      label: 'Build and links',
      lines: ['astro build, lychee'],
      at: [322, 41, 142, 54],
      note: 'Builds the whole site, then follows its links, both to its own pages and to other sites. A dead link fails the check.',
    },
    {
      id: 'tests',
      label: 'Chatbot tests',
      lines: ['offline, no AWS'],
      at: [476, 41, 142, 54],
      note: 'Runs the chatbot’s code against stand-ins for AWS: the question limits, the daily spending stop, forged messages. No model is called, so a test run costs nothing.',
    },
    {
      id: 'merge',
      label: 'Merge to main',
      lines: ['path filters route it'],
      at: [1, 143, 630, 54],
      key: true,
      note: 'Only the main branch deploys. Path filters start just the workflow whose files changed, so a typo fix in a blog post never plans the infrastructure.',
    },
    {
      id: 'site',
      label: 'site.yml',
      lines: ['for site/**', 'build, then publish to S3', 'clear the CDN cache', 'verify, then Lighthouse'],
      at: [1, 231, 196, 116],
      note: 'Builds the site, refuses to upload an empty build, copies it to S3 and clears the CDN cache. It passes only when the live address answers with a 200. Lighthouse then scores the live site, as advice only.',
    },
    {
      id: 'infra',
      label: 'infra.yml',
      lines: ['for infra/**', 'fmt, validate, tflint', 'checkov, plan on the PR', 'approval, then apply'],
      at: [218, 231, 196, 116],
      note: 'Checks the Terraform and posts the plan on the pull request, where it can be read before merging. The apply then waits until Luis approves it.',
    },
    {
      id: 'lambda',
      label: 'lambda.yml',
      lines: ['for lambda/**', 'package', 'UpdateFunctionCode', 'smoke-test /api/chat'],
      at: [435, 231, 196, 116],
      note: 'Packages the function and updates its code, nothing else. Then it asks the live chatbot a real question through CloudFront, and fails if the answer does not come from the site’s content.',
    },
    {
      id: 'oidc',
      label: 'OIDC to AWS',
      lines: ['one least-privilege role per job, no stored AWS keys'],
      at: [1, 391, 630, 54],
      note: 'GitHub signs a short-lived token for each run, and AWS exchanges it for temporary credentials to one role. No AWS key is kept anywhere, so there is none to leak.',
    },
  ],
  wires: [
    { from: 'gitleaks', to: 'merge' },
    { from: 'resume', to: 'merge' },
    { from: 'links', to: 'merge' },
    { from: 'tests', to: 'merge' },
    { from: 'merge', to: 'site' },
    { from: 'merge', to: 'infra' },
    { from: 'merge', to: 'lambda' },
    { from: 'site', to: 'oidc' },
    { from: 'infra', to: 'oidc' },
    { from: 'lambda', to: 'oidc' },
  ],
};

export const jenkinsPipeline: DiagramData = {
  title: 'Pipeline stages, in order',
  desc: 'Seven phases run one after the other: prepare, scan the source, build and test, check quality, build and scan the image, deploy, and verify. A last step always publishes the result, even when the build failed.',
  width: 632,
  height: 208,
  blocks: [
    {
      id: 'prepare',
      label: 'Prepare',
      lines: ['checkout', 'preflight check'],
      at: [1, 1, 136, 74],
      note: 'Clean workspace, checkout, then a preflight check that fails fast if docker, kubectl, trivy, gitleaks or node is missing.',
    },
    {
      id: 'source',
      label: 'Security, source',
      lines: ['Gitleaks', 'Trivy filesystem'],
      at: [165, 1, 136, 74],
      note: 'Gitleaks looks for secrets, including in git history. Trivy scans the filesystem for HIGH and CRITICAL findings in the source.',
    },
    {
      id: 'test',
      label: 'Build and test',
      lines: ['npm ci', 'Jest, 53 tests'],
      at: [329, 1, 136, 74],
      note: 'npm ci gives a reproducible install from the lock file. Jest runs 53 tests at about 100% coverage and gates the build.',
    },
    {
      id: 'quality',
      label: 'Quality',
      lines: ['SonarQube', 'quality gate'],
      at: [493, 1, 136, 74],
      note: 'SonarQube runs static analysis, then the pipeline polls its quality gate.',
    },
    {
      id: 'image',
      label: 'Security, image',
      lines: ['Docker, non-root', 'Trivy image'],
      at: [1, 133, 136, 74],
      note: 'Docker builds the production image on Alpine, non-root. Trivy scans the built image for HIGH and CRITICAL findings.',
    },
    {
      id: 'deploy',
      label: 'Deploy',
      lines: ['kubectl apply', 'rolling update'],
      at: [165, 133, 136, 74],
      note: 'The image is imported into the cluster node. kubectl apply sets up the app (2 replicas), Prometheus and Grafana, then a rolling update moves to the new build number.',
    },
    {
      id: 'verify',
      label: 'Verify',
      lines: ['pods and /health', 'monitoring'],
      at: [329, 133, 136, 74],
      note: 'Pods must be ready and /health must answer inside the cluster. Prometheus must answer app_uptime_seconds, and Grafana must report its database healthy.',
    },
    {
      id: 'publish',
      label: 'Publish status',
      lines: ['always, at the end', 'ConfigMap'],
      at: [493, 133, 136, 74],
      key: true,
      note: 'pipeline-status.json is written into a ConfigMap the app reads, even when the build failed.',
    },
  ],
  wires: [
    { from: 'prepare', to: 'source' },
    { from: 'source', to: 'test' },
    { from: 'test', to: 'quality' },
    { from: 'quality', to: 'image' },
    { from: 'image', to: 'deploy' },
    { from: 'deploy', to: 'verify' },
    { from: 'verify', to: 'publish' },
  ],
};

/* The capstone network. DECISIONS.md #18 and #57 hold here too: no client, no
 * provider, no hardware makes or models, no addressing. */

export const networkBefore: DiagramData = {
  title: 'The original network',
  desc: 'Two separate broadband routers, one per floor, each feeding its access points directly: two on the ground floor and one on the second. There is no firewall, no switch and no segmentation between them.',
  width: 632,
  height: 372,
  areas: [
    { label: 'Ground floor', at: [1, 87, 400, 284], labelAt: 'bottom' },
    { label: 'Second floor', at: [413, 87, 218, 284], labelAt: 'bottom' },
  ],
  blocks: [
    {
      id: 'internet',
      label: 'Internet',
      at: [236, 1, 160, 46],
      note: 'Recorded lectures, digital modules and online mock exams all depend on it. The building reached it through two separate broadband subscriptions, one per floor.',
    },
    {
      id: 'router-1',
      label: 'Router 1',
      lines: ['consumer grade'],
      at: [121, 101, 160, 54],
      note: 'A consumer-grade router on the first broadband line, for the ground floor. There was no firewall, and nothing behind it kept students, staff and guests apart.',
    },
    {
      id: 'router-2',
      label: 'Router 2',
      lines: ['consumer grade'],
      at: [442, 101, 160, 54],
      note: 'The same arrangement again for the second floor, on its own line. Two routers meant two separate sets of rules, which in practice meant no rules.',
    },
    {
      id: 'ap-1',
      label: 'Access point 1',
      lines: ['Study Hub 1'],
      at: [15, 193, 180, 54],
      note: 'Wi-Fi for Study Hub 1, on a cable from Router 1. The access points were spread unevenly, so some parts of the hub were noticeably worse than others.',
    },
    {
      id: 'ap-2',
      label: 'Access point 2',
      lines: ['Study Hub 1'],
      at: [207, 193, 180, 54],
      note: 'The second one in Study Hub 1, also on a cable from Router 1. The old positions looked tidy on a floor plan and left dead spots in the corners.',
    },
    {
      id: 'ap-3',
      label: 'Access point 3',
      lines: ['Study Hub 2'],
      at: [427, 193, 190, 54],
      note: 'The only access point in Study Hub 2. At peak hours each hub has more than a hundred devices on the wireless at once.',
    },
    {
      id: 'devices-1',
      label: 'Laptops and phones',
      at: [15, 285, 372, 46],
      note: 'The students’ own devices, in the same broadcast domain as the admin machines. A basic port scan from the student Wi-Fi found services a student has no business seeing.',
    },
    {
      id: 'devices-2',
      label: 'Laptops and phones',
      at: [427, 285, 190, 46],
      note: 'The students upstairs. Here too, students, staff and guests shared one network, with no filtering and no access rules.',
    },
  ],
  wires: [
    { from: 'internet', to: 'router-1', kind: 'cable', bend: 67 },
    { from: 'internet', to: 'router-2', kind: 'cable', bend: 67 },
    { from: 'router-1', to: 'ap-1', kind: 'cable' },
    { from: 'router-1', to: 'ap-2', kind: 'cable' },
    { from: 'router-2', to: 'ap-3', kind: 'cable' },
    { from: 'ap-1', to: 'devices-1', kind: 'wireless' },
    { from: 'ap-2', to: 'devices-1', kind: 'wireless' },
    { from: 'ap-3', to: 'devices-2', kind: 'wireless' },
  ],
};

export const networkAfter: DiagramData = {
  title: 'The redesigned network',
  desc: 'Two broadband modems feed one firewall router. Behind it a managed switch connects a wireless controller, a server and four access points, two on each floor.',
  width: 632,
  height: 488,
  areas: [
    { label: 'Ground floor', at: [1, 313, 309, 174], labelAt: 'bottom' },
    { label: 'Second floor', at: [322, 313, 309, 174], labelAt: 'bottom' },
  ],
  blocks: [
    {
      id: 'internet',
      label: 'Internet',
      at: [236, 1, 160, 46],
      note: 'Reached over the same two broadband lines as before. Both come from one provider and can fail together, so a second provider is among the recommendations the team handed over.',
    },
    {
      id: 'modem-1',
      label: 'Modem 1',
      at: [126, 75, 160, 46],
      note: 'The first broadband line comes in here. Both lines were already paid for, so the design keeps them.',
    },
    {
      id: 'modem-2',
      label: 'Modem 2',
      at: [346, 75, 160, 46],
      note: 'The second line. Two lines into one gateway is cheap redundancy, and the gateway balances the load between them.',
    },
    {
      id: 'firewall',
      label: 'Firewall router',
      lines: ['routing and policy'],
      at: [226, 149, 180, 54],
      key: true,
      note: 'Both lines end here, and it is the one place where routing and policy live. Four VLANs keep students, lecturers, admin and guests apart, and nothing crosses unless a rule allows it.',
    },
    {
      id: 'controller',
      label: 'Wireless controller',
      lines: ['captive portal'],
      at: [1, 231, 180, 54],
      note: 'Sets up and watches all four access points from one place, so one change reaches all of them. It also shows the page where people sign in.',
    },
    {
      id: 'switch',
      label: 'Switch',
      lines: ['managed, four VLANs'],
      at: [226, 231, 180, 54],
      note: 'A managed switch that carries the four VLANs to the controller, the server and every access point. All of these links are cables.',
    },
    {
      id: 'server',
      label: 'Server',
      lines: ['RADIUS and DHCP'],
      at: [451, 231, 180, 54],
      note: 'RADIUS checks who is signing in, so nobody shares a password. DHCP then hands out an address in the right range for the VLAN the device landed on.',
    },
    {
      id: 'ap-1',
      label: 'Access point 1',
      lines: ['Study Hub 1'],
      at: [14, 327, 136, 54],
      note: 'One of four, two on each floor. They were placed from a survey of where the seats are, not from the ceiling grid.',
    },
    {
      id: 'ap-2',
      label: 'Access point 2',
      lines: ['Study Hub 1'],
      at: [161, 327, 136, 54],
      note: 'The second one in Study Hub 1. A heatmap after the move showed a stable signal across more than 90% of the seating area, with no dead corners left.',
    },
    {
      id: 'ap-3',
      label: 'Access point 3',
      lines: ['Study Hub 2'],
      at: [335, 327, 136, 54],
      note: 'The first of two in Study Hub 2, which had only one before. It hangs off the shared switch instead of a router of its own.',
    },
    {
      id: 'ap-4',
      label: 'Access point 4',
      lines: ['Study Hub 2'],
      at: [482, 327, 136, 54],
      note: 'The fourth one, new in this design. The network is sized for about 30% more devices than the hubs hold today, because headroom is cheaper to buy at install time than to add later.',
    },
    {
      id: 'devices-1',
      label: 'Laptops and phones',
      at: [14, 405, 283, 46],
      note: 'The only wireless part of the network. People sign in as themselves on a captive portal, so one account can be stopped without changing anything for anyone else.',
    },
    {
      id: 'devices-2',
      label: 'Laptops and phones',
      at: [335, 405, 283, 46],
      note: 'Each device lands in the VLAN of the person using it: student, lecturer, admin or guest. The rule belongs to the person, so it still holds when they move desks.',
    },
  ],
  wires: [
    { from: 'internet', to: 'modem-1', kind: 'cable' },
    { from: 'internet', to: 'modem-2', kind: 'cable' },
    { from: 'modem-1', to: 'firewall', kind: 'cable' },
    { from: 'modem-2', to: 'firewall', kind: 'cable' },
    { from: 'firewall', to: 'switch', kind: 'cable' },
    { from: 'switch', to: 'controller', kind: 'cable' },
    { from: 'switch', to: 'server', kind: 'cable' },
    { from: 'switch', to: 'ap-1', kind: 'cable', bend: 299 },
    { from: 'switch', to: 'ap-2', kind: 'cable', bend: 299 },
    { from: 'switch', to: 'ap-3', kind: 'cable', bend: 299 },
    { from: 'switch', to: 'ap-4', kind: 'cable', bend: 299 },
    { from: 'ap-1', to: 'devices-1', kind: 'wireless' },
    { from: 'ap-2', to: 'devices-1', kind: 'wireless' },
    { from: 'ap-3', to: 'devices-2', kind: 'wireless' },
    { from: 'ap-4', to: 'devices-2', kind: 'wireless' },
  ],
};
