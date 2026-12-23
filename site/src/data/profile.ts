/**
 * The settled facts, in one place.
 *
 * This file is the single source for the header, the About section, the
 * résumé-adjacent copy, and — from M5 — the chatbot corpus that the build
 * writes to S3 (DECISIONS.md #20, #29). One source means the bot cannot drift
 * from the page by construction.
 *
 * The domain is deliberately NOT here. It lives in astro.config.mjs `site`
 * and in Terraform's var.domain_name, and nowhere else (DECISIONS.md #25).
 */

export const profile = {
  name: 'Luis Zara',

  /** The masthead uses the full legal-style name (DECISIONS.md #47); the
   * short form stays everywhere identity is compact — the browser tab, the
   * sidebar brand, OG metadata. */
  fullName: 'Luis Joaquin V. Zara',

  /** DECISIONS.md #65 — the title of the job Luis holds now. Replaces #26's label. */
  role: 'SRE / DevOps Engineer',

  /** DECISIONS.md #65 — Luis is employed and not looking. This line says where he
   * works; `openToWork` is what the chatbot corpus reads, so the bot cannot
   * offer him to a recruiter. */
  availability: 'Currently at Amihan Global Strategies',
  openToWork: false,

  location: {
    city: 'Quezon City',
    region: 'Metro Manila',
  },

  /** DECISIONS.md #19 — goes in About, not the H1.
   *
   * "graduate (May 2026)", not a bare "2026": this line is also the corpus's
   * `education` field, and a year with no verb reads to the model as an
   * expected date — the bot was telling recruiters Luis is still studying. */
  level: 'BSIT graduate, University of Santo Tomas (May 2026)',

  /**
   * DECISIONS.md #19 — Luis's own words. Use close to verbatim; do not
   * "improve" this into marketing copy.
   */
  intro:
    'My interest in infrastructure started with networking. I liked understanding how ' +
    'devices communicate, what happens behind the scenes when you access a service, and ' +
    'eventually how those same concepts translate into cloud environments.',

  /** DECISIONS.md #19 — the in-progress cert ships, visually separated.
   *
   * #51 — each earned cert carries its official Credly emblem (uploaded to
   * site/public/) and its public verification URL, which is the point of the
   * carousel: not "he says so" but "click through and check". `issued` /
   * `expires` are YYYY-MM strings; null renders as nothing rather than as a
   * made-up date. `tier` colours the carousel accents. */
  certifications: {
    earned: [
      {
        code: 'DOP-C02',
        name: 'AWS Certified DevOps Engineer - Professional',
        tier: 'professional',
        emblem: '/aws-certified-devops-engineer-professional.png',
        credly: 'https://www.credly.com/badges/600ff36d-aea6-49e9-b84f-34dc2a1db502/public_url',
        issued: null as string | null,
        expires: null as string | null,
      },
      {
        code: 'SAA-C03',
        name: 'AWS Certified Solutions Architect - Associate',
        tier: 'associate',
        emblem: '/aws-certified-solutions-architect-associate.png',
        credly: 'https://www.credly.com/badges/cdb04379-554a-47ff-a0a5-c7868348ab8c/public_url',
        issued: null as string | null,
        expires: null as string | null,
      },
      // AWS renamed this credential; SOA-C03 is now CloudOps Engineer, not
      // SysOps Administrator. Matching the résumé matters — a recruiter
      // cross-checking the two should find the same words.
      {
        code: 'SOA-C03',
        name: 'AWS Certified CloudOps Engineer - Associate',
        tier: 'associate',
        emblem: '/aws-certified-cloudops-engineer-associate.png',
        credly: 'https://www.credly.com/badges/5809f1d4-ffc5-47f7-a579-8e8db9de2fad/public_url',
        issued: null as string | null,
        expires: null as string | null,
      },
    ],
    inProgress: [{ code: 'AIF-C01', name: 'AWS Certified AI Practitioner', tier: 'foundational' }],
  },

  /**
   * DECISIONS.md #15 / #28 — the email is published unguarded, click-to-copy,
   * no form and no mailto:. Changing it is a one-line change here.
   */
  email: 'luisjoaquinzara@gmail.com',

  links: {
    github: 'https://github.com/luiszaragh',
    /** TODO: add the real profile URL — nothing is rendered while this is null. */
    linkedin: 'https://www.linkedin.com/in/luis-joaquin-zara/',
  },
} as const;

export type Profile = typeof profile;

/**
 * DECISIONS.md #23 — section 05. Text follows the résumé, which is the source
 * of record; the Amihan entry is newer than the PDF and is Luis's own wording.
 */
export const experience = [
  {
    role: 'SRE / DevOps Engineer',
    org: 'Amihan Global Strategies',
    kind: 'Full-time',
    start: 'Nov 2026',
    end: 'Present',
    location: 'Philippines',
    bullets: [
      'Manage AWS infrastructure and run security checks, including secrets rotation.',
      'Produce cost management reports and find ways to reduce cloud spend.',
    ],
  },
  {
    role: 'Delivery Intern',
    org: 'Noventiq Services International Philippines Inc.',
    kind: 'Internship',
    start: 'Feb 2026',
    end: 'Jun 2026',
    location: 'Philippines',
    bullets: [
      'Developed PowerShell scripts to automate bulk Microsoft 365 provisioning, UPN-to-alias migration, and SMTP address updates for 300+ users and 1,000+ records in a hybrid Microsoft Entra ID environment.',
      'Supported testing and troubleshooting of Microsoft 365, Entra ID, Intune, Defender, BitLocker, Data Loss Prevention (DLP), and SAML single sign-on (SSO) in enterprise lab environments.',
    ],
  },
] as const;

/**
 * The résumé names the capstone client. The site's own pages do not
 * (DECISIONS.md #18, restated in #57), so the client is described here and
 * never named.
 */
export const education = [
  {
    school: 'University of Santo Tomas',
    degree: 'BS Information Technology, Network and Security Track',
    start: 'Aug 2022',
    end: 'May 2026',
    location: 'Manila, Philippines',
    capstone: {
      title: 'Network Server Implementation for a review center',
      role: 'Project Manager / Network Engineer',
      slug: 'network-capstone',
      bullets: [
        'Designed a segmented, failover-ready network for 500+ users using VLANs, ACLs, and role-based segmentation, upgrading firewall routers, managed PoE switches, and access points to reach 99% uptime and 90%+ wireless coverage.',
        'Deployed and administered a Kali Linux server running FreeRADIUS, DHCP, and Samba for centralized authentication, network access control, IP address allocation, and secure file sharing.',
      ],
    },
  },
] as const;

/**
 * DECISIONS.md #14 — a card says "I did a thing"; every project also gets a
 * dedicated page: problem, architecture, key decisions, what broke, outcome.
 * `highlights` are the résumé's bullets, word for word where the client rule
 * above allows it.
 */
export const projects = [
  {
    slug: 'devsecops-cicd-pipeline',
    title: 'DevSecOps CI/CD pipeline',
    status: 'live',
    summary:
      'A Jenkins pipeline that scans, tests, builds, deploys and observes a containerised app on Kubernetes. Fifteen stages, five security and quality tools, and a dashboard fed by the pipeline’s own output.',
    stack: ['Jenkins', 'Docker', 'Kubernetes', 'Trivy', 'Gitleaks', 'SonarQube', 'Prometheus', 'Grafana', 'Node.js'],
    highlights: [
      'Built a 15-stage Jenkins pipeline that tests (Jest), security-scans (Trivy, SonarQube, Gitleaks), containerizes (Docker), and deploys a Node.js app to Kubernetes with smoke tests and rollback-safe rolling updates.',
      'Integrated Prometheus metrics, Grafana dashboards, and a live web portal showing scan results, quality gates, and build history after every run, with monitoring health enforced as a build gate.',
      'Led architecture and code review with AI pair-programming (Claude Code); authored ADRs, runbooks, and a security model so the lab serves as a reference blueprint for production CI/CD.',
    ],
    repo: 'https://github.com/luiszaragh/DevOps-CICD-Pipeline-Project',
  },
  {
    slug: 'joaqs-online',
    title: 'joaqs.online on AWS',
    status: 'live',
    summary:
      'This website: a serverless stack on AWS and Cloudflare, provisioned with Terraform and released by GitHub Actions without a single stored cloud key.',
    stack: ['Terraform', 'AWS', 'Cloudflare', 'GitHub Actions'],
    highlights: [
      'Architected and provisioned 51 AWS and Cloudflare resources across 5 reusable Terraform modules (S3, CloudFront with Origin Access Control, ACM, Lambda, DynamoDB, Cloudflare DNS), with encrypted S3 remote state and state locking. Operated the production stack for under $1/month on pay-per-request serverless infrastructure.',
      'Eliminated long-lived cloud credentials by federating GitHub Actions to AWS IAM through OIDC, with trust policies scoped to a single repository and branch. Enforced Gitleaks secret scanning across full Git history and Checkov/TFLint policy checks as blocking gates on every infrastructure change.',
      'Engineered a GitHub Actions CI/CD pipeline that builds, deploys to S3, invalidates the CloudFront cache, and runs a post-deploy health check, releasing every commit to production in about 30 seconds. Codified a $10/month AWS Budgets alarm with SNS alerting to cap spend.',
      'Developed a serverless AI chatbot on AWS Lambda and Amazon Bedrock with a DynamoDB response cache keyed on a SHA-256 content fingerprint. The cache serves 51% of queries at 0.2 s median latency instead of 1.3 s (6.5× faster) and cuts p95 latency from 2.7 s to 0.24 s.',
    ],
    repo: 'https://github.com/luiszaragh/joaqs.online',
  },
  {
    slug: 'network-capstone',
    title: 'Campus wireless network redesign',
    status: 'live',
    summary:
      'Replaced a flat, unsegmented wireless network at a CPA review centre with a VLAN-segmented one behind a firewall, with RADIUS-backed captive-portal authentication and centrally managed access points.',
    stack: ['VLAN segmentation', 'RADIUS', 'DHCP', 'Firewall policy', 'ACLs', 'Captive portal', 'Wireless site survey'],
    highlights: education[0].capstone.bullets,
    repo: null,
  },
] as const;

/**
 * DECISIONS.md #6 — grouped, no proficiency bars. A bar claiming "Terraform
 * 85%" is a number nobody can defend in an interview.
 *
 * Copied from the résumé's Technical Skills, group for group, so the site and
 * the PDF a recruiter downloads cannot disagree.
 */
export const skills = [
  {
    group: 'Cloud (AWS)',
    items: ['EC2', 'IAM', 'S3', 'VPC', 'CloudFront', 'Lambda', 'DynamoDB', 'Bedrock', 'CloudWatch', 'CloudFormation', 'CodeDeploy'],
  },
  {
    group: 'DevOps and IaC',
    items: ['Terraform', 'Docker', 'Kubernetes', 'Jenkins', 'GitHub Actions', 'Git', 'GitHub', 'Claude Code'],
  },
  {
    group: 'Security and monitoring',
    items: ['Trivy', 'SonarQube', 'Gitleaks', 'Checkov', 'TFLint', 'Prometheus', 'Grafana'],
  },
  {
    group: 'Microsoft 365',
    items: ['Entra ID', 'Intune', 'Purview', 'Defender', 'Outlook', 'SharePoint'],
  },
  {
    group: 'Programming',
    items: ['Python', 'Bash', 'PowerShell', 'JavaScript', 'Java', 'PHP', 'HTML', 'CSS'],
  },
  {
    group: 'Networking and OS',
    items: ['Cisco', 'AWS Networking', 'Windows Server', 'TP-Link', 'Cisco Packet Tracer', 'Linux', 'Windows', 'macOS'],
  },
] as const;
