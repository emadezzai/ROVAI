"""Deterministic project scanner: stack fingerprint, env-var inventory, readiness scorecard.

Same repository in -> same answer out. No LLM guessing about which framework is in use.

Usage (from a project root):
  python3 tools/project_scan.py                 # write emad-project/STACK.json + ARCHITECTURE-HEALTH.md
  python3 tools/project_scan.py --json          # print STACK.json to stdout, write nothing
  python3 tools/project_scan.py --root <dir>    # scan another directory

Exit code is 0 unless the scan itself fails; health FAIL rows are reported, not raised
(the security gate and workflow gate decide what blocks).
"""
from __future__ import annotations

import fnmatch
import json
import os
import re
import subprocess
import sys
from datetime import date
from pathlib import Path

SKIP_DIRS = {
    '.git', 'node_modules', '.venv', 'venv', 'env', '__pycache__', '.next', '.nuxt', 'dist', 'build', 'out',
    '.turbo', '.cache', 'coverage', 'target', '.idea', '.vscode', 'emad-project', 'work', '.gradle', 'Pods',
    '.dart_tool', '.expo', '.svelte-kit', '.output', '.terraform', 'vendor',
}
MAX_DEPTH = 7
MAX_FILES = 60000
SOURCE_EXTS = {'.js', '.jsx', '.ts', '.tsx', '.mjs', '.cjs', '.vue', '.svelte', '.py', '.go', '.rb', '.php', '.rs', '.java', '.kt', '.dart', '.cs'}

# Each component: id, name, category, plain-English role for non-coders, detection signals.
# Signals: files (fnmatch on relative path or basename), deps (package names from any manifest), content ((glob, regex)).
COMPONENTS: list[dict] = [
    # Frontend / UI
    {'id': 'nextjs', 'name': 'Next.js', 'cat': 'frontend', 'plain': 'React-based website framework that renders pages on the server and the browser.', 'files': ['next.config.*'], 'deps': ['next']},
    {'id': 'react', 'name': 'React', 'cat': 'frontend', 'plain': 'Library that builds the interactive screens users click on.', 'deps': ['react']},
    {'id': 'vue', 'name': 'Vue', 'cat': 'frontend', 'plain': 'Library that builds the interactive screens users click on.', 'deps': ['vue']},
    {'id': 'nuxt', 'name': 'Nuxt', 'cat': 'frontend', 'plain': 'Vue-based website framework with server rendering.', 'files': ['nuxt.config.*'], 'deps': ['nuxt']},
    {'id': 'svelte', 'name': 'Svelte / SvelteKit', 'cat': 'frontend', 'plain': 'Compiler-based UI framework for websites.', 'files': ['svelte.config.*'], 'deps': ['svelte', '@sveltejs/kit']},
    {'id': 'angular', 'name': 'Angular', 'cat': 'frontend', 'plain': 'Full UI framework for large web apps.', 'files': ['angular.json'], 'deps': ['@angular/core']},
    {'id': 'astro', 'name': 'Astro', 'cat': 'frontend', 'plain': 'Content-focused website framework.', 'files': ['astro.config.*'], 'deps': ['astro']},
    {'id': 'remix', 'name': 'Remix / React Router', 'cat': 'frontend', 'plain': 'React website framework with server data loading.', 'deps': ['@remix-run/react', '@react-router/dev']},
    {'id': 'vite', 'name': 'Vite', 'cat': 'build', 'plain': 'Tool that bundles the website code for the browser.', 'files': ['vite.config.*'], 'deps': ['vite']},
    {'id': 'tailwind', 'name': 'Tailwind CSS', 'cat': 'frontend', 'plain': 'Styling system (colors, spacing, layout) used in the UI.', 'files': ['tailwind.config.*'], 'deps': ['tailwindcss']},
    {'id': 'shadcn', 'name': 'shadcn/ui', 'cat': 'frontend', 'plain': 'Ready-made UI components copied into the project.', 'files': ['components.json']},
    # Mobile / desktop
    {'id': 'react-native', 'name': 'React Native', 'cat': 'mobile', 'plain': 'Builds iPhone/Android apps with React.', 'deps': ['react-native']},
    {'id': 'expo', 'name': 'Expo', 'cat': 'mobile', 'plain': 'Toolkit that builds and ships the React Native mobile app.', 'files': ['app.json', 'eas.json'], 'deps': ['expo']},
    {'id': 'flutter', 'name': 'Flutter', 'cat': 'mobile', 'plain': 'Builds iPhone/Android apps in Dart.', 'files': ['pubspec.yaml']},
    {'id': 'electron', 'name': 'Electron', 'cat': 'desktop', 'plain': 'Packages a web app as a desktop program.', 'deps': ['electron']},
    {'id': 'tauri', 'name': 'Tauri', 'cat': 'desktop', 'plain': 'Packages a web app as a lightweight desktop program.', 'files': ['src-tauri/tauri.conf.json'], 'deps': ['@tauri-apps/api']},
    {'id': 'swift-ios', 'name': 'Swift / iOS', 'cat': 'mobile', 'plain': 'Native Apple app code.', 'files': ['*.xcodeproj/*', 'Package.swift']},
    {'id': 'android', 'name': 'Android (Kotlin/Gradle)', 'cat': 'mobile', 'plain': 'Native Android app code.', 'files': ['build.gradle.kts', 'build.gradle', 'AndroidManifest.xml']},
    # Backend / API
    {'id': 'express', 'name': 'Express', 'cat': 'backend', 'plain': 'Node.js server that answers API requests.', 'deps': ['express']},
    {'id': 'nestjs', 'name': 'NestJS', 'cat': 'backend', 'plain': 'Structured Node.js server framework for APIs.', 'deps': ['@nestjs/core']},
    {'id': 'fastify', 'name': 'Fastify', 'cat': 'backend', 'plain': 'Fast Node.js API server.', 'deps': ['fastify']},
    {'id': 'hono', 'name': 'Hono', 'cat': 'backend', 'plain': 'Small API server that runs on edge platforms.', 'deps': ['hono']},
    {'id': 'trpc', 'name': 'tRPC', 'cat': 'backend', 'plain': 'Typed connection between the website and its server functions.', 'deps': ['@trpc/server']},
    {'id': 'graphql', 'name': 'GraphQL', 'cat': 'backend', 'plain': 'Query language the app uses to fetch data from its API.', 'deps': ['graphql', 'apollo-server', '@apollo/server', 'strawberry-graphql', 'graphene']},
    {'id': 'django', 'name': 'Django', 'cat': 'backend', 'plain': 'Python web framework with built-in admin and database layer.', 'files': ['manage.py'], 'deps': ['django']},
    {'id': 'fastapi', 'name': 'FastAPI', 'cat': 'backend', 'plain': 'Python API server.', 'deps': ['fastapi']},
    {'id': 'flask', 'name': 'Flask', 'cat': 'backend', 'plain': 'Small Python web server.', 'deps': ['flask']},
    {'id': 'odoo', 'name': 'Odoo ERP', 'cat': 'backend', 'plain': 'Business ERP platform; custom code lives in addon modules.', 'files': ['__manifest__.py', 'odoo.conf']},
    {'id': 'rails', 'name': 'Ruby on Rails', 'cat': 'backend', 'plain': 'Ruby web framework.', 'files': ['config/routes.rb'], 'deps': ['rails']},
    {'id': 'laravel', 'name': 'Laravel', 'cat': 'backend', 'plain': 'PHP web framework.', 'files': ['artisan'], 'deps': ['laravel/framework']},
    {'id': 'go', 'name': 'Go service', 'cat': 'backend', 'plain': 'Compiled server program written in Go.', 'files': ['go.mod']},
    {'id': 'rust', 'name': 'Rust', 'cat': 'backend', 'plain': 'Compiled program written in Rust.', 'files': ['Cargo.toml']},
    {'id': 'spring', 'name': 'Spring Boot', 'cat': 'backend', 'plain': 'Java server framework.', 'files': ['pom.xml'], 'content': [('pom.xml', r'spring-boot')]},
    {'id': 'dotnet', 'name': '.NET', 'cat': 'backend', 'plain': 'C# server or app.', 'files': ['*.csproj', '*.sln']},
    # Data
    {'id': 'supabase', 'name': 'Supabase', 'cat': 'data', 'plain': 'Hosted Postgres database + login + file storage. Access rules (RLS) decide who can read/write each table.', 'files': ['supabase/config.toml', 'supabase/migrations/*'], 'deps': ['@supabase/supabase-js', '@supabase/ssr', 'supabase']},
    {'id': 'firebase', 'name': 'Firebase', 'cat': 'data', 'plain': 'Google hosted database, login and storage. Security rules decide access.', 'files': ['firebase.json', 'firestore.rules'], 'deps': ['firebase', 'firebase-admin']},
    {'id': 'postgres', 'name': 'PostgreSQL', 'cat': 'data', 'plain': 'Main relational database where records are stored.', 'deps': ['pg', 'postgres', 'psycopg', 'psycopg2', 'psycopg2-binary', 'asyncpg'], 'content': [('docker-compose*.y*ml', r'image:\s*["\']?postgres'), ('compose*.y*ml', r'image:\s*["\']?postgres')]},
    {'id': 'mysql', 'name': 'MySQL / MariaDB', 'cat': 'data', 'plain': 'Relational database where records are stored.', 'deps': ['mysql', 'mysql2', 'pymysql', 'mysqlclient'], 'content': [('docker-compose*.y*ml', r'image:\s*["\']?(mysql|mariadb)')]},
    {'id': 'mongodb', 'name': 'MongoDB', 'cat': 'data', 'plain': 'Document database where records are stored as JSON-like documents.', 'deps': ['mongodb', 'mongoose', 'pymongo', 'motor']},
    {'id': 'sqlite', 'name': 'SQLite', 'cat': 'data', 'plain': 'Single-file local database.', 'deps': ['better-sqlite3', 'sqlite3'], 'files': ['*.sqlite', '*.sqlite3', '*.db']},
    {'id': 'redis', 'name': 'Redis', 'cat': 'data', 'plain': 'Fast in-memory store used for cache, sessions or job queues.', 'deps': ['redis', 'ioredis', '@upstash/redis'], 'content': [('docker-compose*.y*ml', r'image:\s*["\']?redis')]},
    {'id': 'prisma', 'name': 'Prisma', 'cat': 'orm', 'plain': 'Code layer that talks to the database and manages schema changes.', 'files': ['prisma/schema.prisma', 'schema.prisma'], 'deps': ['prisma', '@prisma/client']},
    {'id': 'drizzle', 'name': 'Drizzle ORM', 'cat': 'orm', 'plain': 'Code layer that talks to the database and manages schema changes.', 'files': ['drizzle.config.*'], 'deps': ['drizzle-orm']},
    {'id': 'typeorm', 'name': 'TypeORM', 'cat': 'orm', 'plain': 'Code layer that talks to the database.', 'deps': ['typeorm']},
    {'id': 'sqlalchemy', 'name': 'SQLAlchemy / Alembic', 'cat': 'orm', 'plain': 'Python database layer and schema migrations.', 'files': ['alembic.ini'], 'deps': ['sqlalchemy', 'alembic']},
    {'id': 's3', 'name': 'S3-compatible storage', 'cat': 'data', 'plain': 'Cloud file storage (uploads, images, exports).', 'deps': ['@aws-sdk/client-s3', 'boto3', 'minio']},
    # Infra / edge / deploy
    {'id': 'docker', 'name': 'Docker', 'cat': 'infra', 'plain': 'Packages the app into containers so it runs the same everywhere.', 'files': ['Dockerfile', '*.Dockerfile', 'docker-compose*.y*ml', 'compose*.y*ml']},
    {'id': 'nginx', 'name': 'Nginx', 'cat': 'edge', 'plain': 'Front door web server: HTTPS, routing to the app, security headers.', 'files': ['nginx.conf', '*/nginx.conf', 'nginx/*.conf', 'conf.d/*.conf', 'sites-available/*'], 'content': [('docker-compose*.y*ml', r'image:\s*["\']?nginx')]},
    {'id': 'caddy', 'name': 'Caddy', 'cat': 'edge', 'plain': 'Front door web server with automatic HTTPS.', 'files': ['Caddyfile']},
    {'id': 'traefik', 'name': 'Traefik', 'cat': 'edge', 'plain': 'Front door router for containers.', 'files': ['traefik.y*ml', 'traefik.toml']},
    {'id': 'vercel', 'name': 'Vercel', 'cat': 'deploy', 'plain': 'Hosting platform that deploys the website.', 'files': ['vercel.json', '.vercel/project.json']},
    {'id': 'netlify', 'name': 'Netlify', 'cat': 'deploy', 'plain': 'Hosting platform that deploys the website.', 'files': ['netlify.toml']},
    {'id': 'cloudflare', 'name': 'Cloudflare Workers/Pages', 'cat': 'deploy', 'plain': 'Edge hosting that runs code close to users.', 'files': ['wrangler.toml', 'wrangler.json*'], 'deps': ['wrangler']},
    {'id': 'fly', 'name': 'Fly.io', 'cat': 'deploy', 'plain': 'Hosting platform that runs the app containers.', 'files': ['fly.toml']},
    {'id': 'render', 'name': 'Render', 'cat': 'deploy', 'plain': 'Hosting platform.', 'files': ['render.yaml']},
    {'id': 'heroku', 'name': 'Heroku', 'cat': 'deploy', 'plain': 'Hosting platform.', 'files': ['Procfile', 'app.json']},
    {'id': 'kubernetes', 'name': 'Kubernetes', 'cat': 'infra', 'plain': 'System that runs and scales many containers in production.', 'files': ['k8s/*', 'kubernetes/*', 'kustomization.y*ml', 'Chart.yaml', 'helm/*']},
    {'id': 'terraform', 'name': 'Terraform', 'cat': 'infra', 'plain': 'Code that creates the cloud servers and services.', 'files': ['*.tf']},
    {'id': 'aws', 'name': 'AWS (CDK/SAM/Serverless)', 'cat': 'deploy', 'plain': 'Amazon cloud deployment config.', 'files': ['cdk.json', 'template.yaml', 'serverless.y*ml']},
    {'id': 'github-actions', 'name': 'GitHub Actions CI', 'cat': 'ci', 'plain': 'Automatic checks that run on every push or pull request.', 'files': ['.github/workflows/*']},
    {'id': 'gitlab-ci', 'name': 'GitLab CI', 'cat': 'ci', 'plain': 'Automatic checks that run on every push.', 'files': ['.gitlab-ci.yml']},
    # Auth / payments / messaging / observability
    {'id': 'nextauth', 'name': 'Auth.js / NextAuth', 'cat': 'auth', 'plain': 'Handles user login sessions.', 'deps': ['next-auth', '@auth/core']},
    {'id': 'clerk', 'name': 'Clerk', 'cat': 'auth', 'plain': 'Hosted user login and accounts.', 'deps': ['@clerk/nextjs', '@clerk/clerk-react', '@clerk/backend']},
    {'id': 'auth0', 'name': 'Auth0', 'cat': 'auth', 'plain': 'Hosted user login.', 'deps': ['@auth0/nextjs-auth0', 'auth0']},
    {'id': 'better-auth', 'name': 'Better Auth / Lucia', 'cat': 'auth', 'plain': 'Self-hosted user login library.', 'deps': ['better-auth', 'lucia']},
    {'id': 'keycloak', 'name': 'Keycloak', 'cat': 'auth', 'plain': 'Self-hosted login server.', 'deps': ['keycloak-js'], 'content': [('docker-compose*.y*ml', r'keycloak')]},
    {'id': 'stripe', 'name': 'Stripe', 'cat': 'payments', 'plain': 'Takes card payments and subscriptions.', 'deps': ['stripe', '@stripe/stripe-js']},
    {'id': 'paddle', 'name': 'Paddle / Lemon Squeezy', 'cat': 'payments', 'plain': 'Takes payments and handles sales tax.', 'deps': ['@paddle/paddle-js', '@lemonsqueezy/lemonsqueezy.js']},
    {'id': 'email', 'name': 'Transactional email', 'cat': 'messaging', 'plain': 'Sends emails (sign-up, reset password, receipts).', 'deps': ['resend', 'nodemailer', '@sendgrid/mail', 'postmark', 'sendgrid']},
    {'id': 'queue', 'name': 'Background job queue', 'cat': 'worker', 'plain': 'Runs slow work in the background (emails, imports, reports).', 'deps': ['bullmq', 'bull', 'celery', 'rq', 'dramatiq', 'inngest', '@trigger.dev/sdk', 'amqplib', 'kafkajs', 'pika']},
    {'id': 'sentry', 'name': 'Sentry', 'cat': 'observability', 'plain': 'Reports crashes and errors from real users.', 'deps': ['@sentry/nextjs', '@sentry/node', '@sentry/react', 'sentry-sdk', '@sentry/browser']},
    {'id': 'otel', 'name': 'OpenTelemetry', 'cat': 'observability', 'plain': 'Traces and metrics showing how requests move through the system.', 'deps': ['@opentelemetry/api', '@opentelemetry/sdk-node', 'opentelemetry-api', 'opentelemetry-sdk']},
    {'id': 'posthog', 'name': 'Product analytics', 'cat': 'observability', 'plain': 'Tracks how users use the product.', 'deps': ['posthog-js', 'posthog-node', 'mixpanel-browser', '@amplitude/analytics-browser', '@vercel/analytics']},
    {'id': 'ai-sdk', 'name': 'AI / LLM SDK', 'cat': 'ai', 'plain': 'Calls AI models (Claude, OpenAI, etc.).', 'deps': ['@anthropic-ai/sdk', 'anthropic', 'openai', 'ai', '@ai-sdk/anthropic', 'langchain', '@langchain/core']},
    # Monorepo / tooling / tests
    {'id': 'turbo', 'name': 'Turborepo', 'cat': 'monorepo', 'plain': 'Runs builds across many packages in one repository.', 'files': ['turbo.json']},
    {'id': 'nx', 'name': 'Nx', 'cat': 'monorepo', 'plain': 'Runs builds across many packages in one repository.', 'files': ['nx.json']},
    {'id': 'pnpm-workspace', 'name': 'pnpm workspace', 'cat': 'monorepo', 'plain': 'Several packages share one repository.', 'files': ['pnpm-workspace.yaml']},
    {'id': 'typescript', 'name': 'TypeScript', 'cat': 'language', 'plain': 'JavaScript with type checks that catch mistakes before running.', 'files': ['tsconfig.json'], 'deps': ['typescript']},
    {'id': 'python', 'name': 'Python', 'cat': 'language', 'plain': 'Python code.', 'files': ['pyproject.toml', 'requirements*.txt', 'setup.py', 'Pipfile']},
    {'id': 'playwright', 'name': 'Playwright', 'cat': 'testing', 'plain': 'Robot browser that clicks through the app and takes screenshots.', 'files': ['playwright.config.*'], 'deps': ['@playwright/test', 'playwright', 'pytest-playwright']},
    {'id': 'cypress', 'name': 'Cypress', 'cat': 'testing', 'plain': 'Robot browser tests.', 'files': ['cypress.config.*'], 'deps': ['cypress']},
    {'id': 'vitest', 'name': 'Vitest', 'cat': 'testing', 'plain': 'Runs automated code tests.', 'files': ['vitest.config.*'], 'deps': ['vitest']},
    {'id': 'jest', 'name': 'Jest', 'cat': 'testing', 'plain': 'Runs automated code tests.', 'files': ['jest.config.*'], 'deps': ['jest']},
    {'id': 'pytest', 'name': 'pytest', 'cat': 'testing', 'plain': 'Runs automated Python tests.', 'files': ['pytest.ini', 'conftest.py'], 'deps': ['pytest']},
]

STACK_PROFILE_MAP = {
    'nextjs': 'nextjs-react', 'react': 'nextjs-react', 'remix': 'nextjs-react', 'vue': 'vue-nuxt', 'nuxt': 'vue-nuxt',
    'express': 'typescript-node', 'nestjs': 'typescript-node', 'fastify': 'typescript-node', 'hono': 'typescript-node',
    'django': 'python-web-api', 'fastapi': 'python-web-api', 'flask': 'python-web-api', 'odoo': 'odoo-erp', 'go': 'go-service',
    'rust': 'rust-service', 'laravel': 'php-laravel', 'supabase': 'supabase', 'firebase': 'firebase', 'nginx': 'nginx-edge',
    'caddy': 'nginx-edge', 'docker': 'docker-compose', 'redis': 'redis-queue', 'queue': 'redis-queue', 'expo': 'mobile',
    'react-native': 'mobile', 'flutter': 'mobile', 'stripe': 'payments', 'paddle': 'payments',
    'prisma': 'relational-db', 'drizzle': 'relational-db', 'sqlalchemy': 'relational-db', 'postgres': 'relational-db', 'mysql': 'relational-db',
}

ENV_PATTERNS = [
    re.compile(r'process\.env\.([A-Z][A-Z0-9_]{2,})'),
    re.compile(r'process\.env\[["\']([A-Z][A-Z0-9_]{2,})["\']\]'),
    re.compile(r'import\.meta\.env\.([A-Z][A-Z0-9_]{2,})'),
    re.compile(r'os\.environ(?:\.get)?\(?\[?["\']([A-Z][A-Z0-9_]{2,})["\']'),
    re.compile(r'os\.getenv\(["\']([A-Z][A-Z0-9_]{2,})["\']'),
    re.compile(r'Deno\.env\.get\(["\']([A-Z][A-Z0-9_]{2,})["\']'),
    re.compile(r'env\(["\']([A-Z][A-Z0-9_]{2,})["\']'),
]
PUBLIC_PREFIXES = ('NEXT_PUBLIC_', 'VITE_', 'PUBLIC_', 'EXPO_PUBLIC_', 'REACT_APP_', 'NUXT_PUBLIC_')
SECRETISH = re.compile(r'SECRET|SERVICE_ROLE|PRIVATE|PASSWORD|_TOKEN$|API_KEY', re.I)


def walk(root: Path) -> list[str]:
    out: list[str] = []
    root_depth = len(root.parts)
    for dirpath, dirnames, filenames in os.walk(root):
        depth = len(Path(dirpath).parts) - root_depth
        dirnames[:] = [d for d in dirnames if d not in SKIP_DIRS and not d.startswith('.') or d in ('.github', '.vercel')]
        if depth >= MAX_DEPTH:
            dirnames[:] = []
        for f in filenames:
            out.append((Path(dirpath) / f).relative_to(root).as_posix())
            if len(out) >= MAX_FILES:
                return out
    return out


def _read(path: Path, limit: int = 400_000) -> str:
    try:
        if path.stat().st_size > limit:
            return ''
        return path.read_text(encoding='utf-8', errors='ignore')
    except OSError:
        return ''


def collect_deps(root: Path, files: list[str]) -> dict[str, set[str]]:
    """Return {dep_name_lower: {manifest paths}} across every manifest type."""
    deps: dict[str, set[str]] = {}

    def add(name: str, src: str):
        name = name.strip().lower()
        if name:
            deps.setdefault(name, set()).add(src)

    for rel in files:
        base = rel.rsplit('/', 1)[-1]
        p = root / rel
        if base == 'package.json':
            try:
                data = json.loads(_read(p) or '{}')
            except json.JSONDecodeError:
                continue
            for key in ('dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies'):
                for n in (data.get(key) or {}):
                    add(n, rel)
        elif re.fullmatch(r'requirements.*\.txt', base) or base == 'Pipfile':
            for line in _read(p).splitlines():
                m = re.match(r'\s*([A-Za-z0-9_.\-]+)', line)
                if m and not line.strip().startswith(('#', '-', '[')):
                    add(m.group(1), rel)
        elif base == 'pyproject.toml':
            text = _read(p)
            for m in re.finditer(r'["\']([A-Za-z0-9_.\-]+)\s*(?:\[[^\]]*\])?\s*(?:[<>=!~^].*?)?["\']', text):
                add(m.group(1), rel)
            for m in re.finditer(r'^\s*([A-Za-z0-9_.\-]+)\s*=\s*["{]', text, re.M):
                add(m.group(1), rel)
        elif base == 'composer.json':
            try:
                data = json.loads(_read(p) or '{}')
            except json.JSONDecodeError:
                continue
            for key in ('require', 'require-dev'):
                for n in (data.get(key) or {}):
                    add(n, rel)
        elif base == 'Gemfile':
            for m in re.finditer(r'''^\s*gem\s+['"]([^'"]+)''', _read(p), re.M):
                add(m.group(1), rel)
        elif base == 'go.mod':
            for m in re.finditer(r'^\s*(?:require\s+)?([\w.\-]+/[\w.\-/]+)\s+v', _read(p), re.M):
                add(m.group(1), rel)
        elif base == 'Cargo.toml':
            for m in re.finditer(r'^\s*([A-Za-z0-9_\-]+)\s*=', _read(p), re.M):
                add(m.group(1), rel)
        elif base == 'pubspec.yaml':
            for m in re.finditer(r'^\s{2}([a-z0-9_]+):', _read(p), re.M):
                add(m.group(1), rel)
    return deps


def _file_match(pattern: str, files: list[str]) -> list[str]:
    hits = []
    for rel in files:
        base = rel.rsplit('/', 1)[-1]
        if fnmatch.fnmatch(rel, pattern) or fnmatch.fnmatch(base, pattern) or fnmatch.fnmatch(rel, '*/' + pattern):
            hits.append(rel)
            if len(hits) >= 3:
                break
    return hits


def detect_components(root: Path, files: list[str], deps: dict[str, set[str]]) -> list[dict]:
    found = []
    for comp in COMPONENTS:
        evidence: list[str] = []
        for pat in comp.get('files', []):
            evidence += [f'file:{h}' for h in _file_match(pat, files)]
        for dep in comp.get('deps', []):
            if dep.lower() in deps:
                evidence.append(f'dep:{dep} ({sorted(deps[dep.lower()])[0]})')
        for glob, rx in comp.get('content', []):
            for h in _file_match(glob, files):
                if re.search(rx, _read(root / h), re.I):
                    evidence.append(f'content:{h}')
                    break
        if evidence:
            found.append({'id': comp['id'], 'name': comp['name'], 'category': comp['cat'], 'plain': comp['plain'],
                          'evidence': sorted(set(evidence))[:4]})
    ids = {c['id'] for c in found}
    # Plain-script repos have no manifest; fall back to file-extension counts so the language is never missing.
    langs = {'.py': ('python', 'Python'), '.ts': ('typescript', 'TypeScript'), '.js': ('javascript', 'JavaScript'),
             '.go': ('go', 'Go'), '.rb': ('ruby', 'Ruby'), '.php': ('php', 'PHP'), '.sh': ('shell', 'Shell scripts'),
             '.rs': ('rust', 'Rust'), '.java': ('java', 'Java'), '.cs': ('dotnet', 'C#')}
    counts: dict[str, int] = {}
    for rel in files:
        ext = Path(rel).suffix
        if ext in langs:
            counts[ext] = counts.get(ext, 0) + 1
    for ext, n in sorted(counts.items(), key=lambda kv: -kv[1]):
        lid, lname = langs[ext]
        if n >= 3 and lid not in ids:
            found.append({'id': lid, 'name': lname, 'category': 'language', 'plain': f'{lname} source code.',
                          'evidence': [f'{n} {ext} files']})
            ids.add(lid)
    # A bare SQLite *.db file in a repo with another database is noise; keep it only when nothing else stores data.
    if 'sqlite' in ids and ids & {'postgres', 'mysql', 'mongodb', 'supabase', 'firebase'}:
        found = [c for c in found if c['id'] != 'sqlite' or any(e.startswith('dep:') for e in c['evidence'])]
    # React is implied by Next/Remix; keep it but mark relation so the map is not double-counted.
    return found


def detect_surfaces(comp_ids: set[str], files: list[str], root: Path) -> list[str]:
    surfaces = []
    if comp_ids & {'nextjs', 'react', 'vue', 'nuxt', 'svelte', 'angular', 'astro', 'remix', 'odoo', 'rails', 'laravel', 'django'} \
            or any(f.endswith(('.html', '.jinja', '.jinja2')) and '/templates/' in '/' + f for f in files):
        surfaces.append('web-ui')
    if comp_ids & {'express', 'nestjs', 'fastify', 'hono', 'trpc', 'graphql', 'django', 'fastapi', 'flask', 'rails', 'laravel',
                   'go', 'spring', 'dotnet', 'odoo', 'supabase', 'firebase'} or any('/api/' in '/' + f for f in files):
        surfaces.append('api')
    if comp_ids & {'react-native', 'expo', 'flutter', 'swift-ios', 'android'}:
        surfaces.append('mobile')
    if comp_ids & {'electron', 'tauri'}:
        surfaces.append('desktop')
    if comp_ids & {'queue'}:
        surfaces.append('worker')
    for rel in files:
        if rel.rsplit('/', 1)[-1] == 'package.json' and '"bin"' in _read(root / rel):
            surfaces.append('cli')
            break
    else:
        if any(re.search(r'\[project\.scripts\]|console_scripts', _read(root / f)) for f in files if f.endswith(('pyproject.toml', 'setup.py'))) \
                or any(f.startswith('cmd/') for f in files) \
                or sum(1 for f in files if f.endswith('.py') and f.split('/')[0] in ('tools', 'bin', 'scripts', 'cli')
                       and "__name__ == '__main__'" in _read(root / f)) >= 2:
            surfaces.append('cli')
    if not surfaces:
        surfaces.append('library')
    return surfaces


def env_inventory(root: Path, files: list[str]) -> dict:
    declared: set[str] = set()
    for rel in files:
        base = rel.rsplit('/', 1)[-1]
        if re.fullmatch(r'\.env\.(example|sample|template|dist|defaults)|env\.example|\.env\.local\.example', base):
            for line in _read(root / rel).splitlines():
                m = re.match(r'\s*(?:export\s+)?([A-Z][A-Z0-9_]*)\s*=', line)
                if m:
                    declared.add(m.group(1))
    used: dict[str, str] = {}
    scanned = 0
    for rel in files:
        if Path(rel).suffix not in SOURCE_EXTS or scanned > 6000:
            continue
        scanned += 1
        text = _read(root / rel, 200_000)
        for rx in ENV_PATTERNS:
            for m in rx.finditer(text):
                used.setdefault(m.group(1), rel)
    public_secrets = sorted(n for n in set(used) | declared if n.startswith(PUBLIC_PREFIXES) and SECRETISH.search(n[n.index('_') + 1:]))
    return {
        'declared': sorted(declared),
        'used': sorted(used),
        'used_not_declared': sorted(set(used) - declared) if declared else [],
        'public_secret_names': public_secrets,
    }


def git_tracked(root: Path, pattern: str) -> list[str]:
    try:
        out = subprocess.run(['git', 'ls-files', '--', pattern], cwd=root, capture_output=True, text=True, timeout=20)
        return [l for l in out.stdout.splitlines() if l]
    except (OSError, subprocess.SubprocessError):
        return []


def health(root: Path, files: list[str], comps: list[dict], deps: dict, env: dict, surfaces: list[str]) -> list[dict]:
    ids = {c['id'] for c in comps}
    cats = {c['category'] for c in comps}
    rows: list[dict] = []

    def row(cid, title, status, why, detail, fix=''):
        rows.append({'id': cid, 'title': title, 'status': status, 'why': why, 'detail': detail, 'fix': fix})

    has = lambda *pats: any(_file_match(p, files) for p in pats)  # noqa: E731
    dep_any = lambda *names: any(n in deps for n in names)  # noqa: E731
    text_any = lambda globs, rx: any(re.search(rx, _read(root / h), re.I) for g in globs for h in _file_match(g, files))  # noqa: E731

    row('vcs', 'Version control', 'PASS' if (root / '.git').exists() else 'FAIL',
        'Every change must be reversible.', '.git present' if (root / '.git').exists() else 'not a git repository', 'git init')
    ci = ids & {'github-actions', 'gitlab-ci'} or has('.circleci/config.yml', 'azure-pipelines.yml', 'bitbucket-pipelines.yml')
    row('ci', 'Automatic checks on every push (CI)', 'PASS' if ci else 'WARN', 'Catches broken code before it reaches users.',
        'CI config found' if ci else 'no CI workflow found', 'Add .github/workflows/ci.yml running lint, typecheck, test, build.')
    tests = has('test_*.py', '*_test.py', '*.test.ts', '*.test.tsx', '*.test.js', '*.spec.ts', '*.spec.js', '*_test.go', '*Test.java', '*_spec.rb')
    row('tests', 'Automated tests', 'PASS' if tests else 'FAIL', 'Proves behavior without clicking by hand.',
        'test files found' if tests else 'no test files found', 'Add tests at the main seams (emad-tdd).')
    if 'web-ui' in surfaces:
        e2e = bool(ids & {'playwright', 'cypress'})
        row('e2e', 'Browser tests with screenshots', 'PASS' if e2e else 'WARN', 'Screenshots prove the screen really works.',
            'browser test tool found' if e2e else 'no Playwright/Cypress config',
            'npm i -D @playwright/test && npx playwright install chromium')
    lint = has('.eslintrc*', 'eslint.config.*', 'biome.json*', 'ruff.toml', '.ruff.toml', '.golangci.y*ml', '.rubocop.yml') \
        or text_any(['pyproject.toml'], r'\[tool\.ruff') or dep_any('eslint', '@biomejs/biome', 'ruff')
    row('lint', 'Linting / static checks', 'PASS' if lint else 'WARN', 'Catches common mistakes automatically.',
        'lint config found' if lint else 'no linter config', 'Add eslint/biome (JS/TS) or ruff (Python).')
    lock = has('package-lock.json', 'pnpm-lock.yaml', 'yarn.lock', 'bun.lock*', 'poetry.lock', 'uv.lock', 'Pipfile.lock', 'Cargo.lock', 'go.sum', 'composer.lock', 'Gemfile.lock')
    if deps:
        row('lockfile', 'Pinned dependency versions (lockfile)', 'PASS' if lock else 'FAIL', 'Same versions on every machine; blocks surprise upgrades.',
            'lockfile found' if lock else 'dependencies declared without a lockfile', 'Commit the lockfile your package manager generates.')
    tracked_env = [f for f in git_tracked(root, '*.env') + git_tracked(root, '.env*') if not re.search(r'example|sample|template|dist', f)]
    row('env-committed', 'Secrets file kept out of git', 'FAIL' if tracked_env else 'PASS', 'A committed .env leaks passwords to anyone with the repo.',
        f'tracked: {", ".join(sorted(set(tracked_env))[:5])}' if tracked_env else 'no .env tracked', 'git rm --cached <file>; rotate every secret in it; add to .gitignore.')
    if env['used']:
        row('env-example', 'Documented environment variables', 'PASS' if env['declared'] else 'WARN', 'New machines/servers need to know which settings exist.',
            f"{len(env['used'])} used, {len(env['declared'])} documented" + (f"; undocumented: {', '.join(env['used_not_declared'][:6])}" if env['used_not_declared'] else ''),
            'Create .env.example with names only (no values).')
    if env['public_secret_names']:
        row('public-secret', 'Secrets exposed to the browser', 'FAIL', 'Variables with a public prefix are shipped to every visitor.',
            ', '.join(env['public_secret_names']), 'Remove the public prefix and read the value only on the server.')
    if cats & {'data', 'orm'}:
        mig = has('migrations/*', '*/migrations/*', 'supabase/migrations/*', 'prisma/migrations/*', 'alembic/versions/*', 'drizzle/*', 'db/migrate/*')
        row('migrations', 'Database changes tracked as migrations', 'PASS' if mig else 'WARN', 'Database changes must be repeatable and reversible.',
            'migration folder found' if mig else 'database detected but no migrations folder', 'Use your ORM/Supabase migration tool; never edit production by hand.')
        row('backups', 'Database backups & restore test', 'UNKNOWN', 'Without a tested restore, one bad command can lose all data.',
            'cannot be seen in code', 'Confirm backups are enabled (e.g. Supabase PITR) and a restore was tested; record in PROJECT.md Manual notes.')
    if 'supabase' in ids:
        try:
            sys.path.insert(0, str(Path(__file__).resolve().parent))
            import security_gate
            rls = security_gate.supabase_rls_findings(root, files)
        except Exception as exc:  # scanner must never crash the scan
            rls = [{'severity': 'medium', 'title': f'RLS scan failed: {exc}'}]
        bad = [f for f in rls if f['severity'] in ('critical', 'high')]
        row('supabase-rls', 'Supabase Row Level Security', 'FAIL' if bad else 'PASS', 'Without RLS anyone with the public key can read/write the table.',
            '; '.join(f['title'] for f in bad[:4]) or 'every migrated table enables RLS with non-trivial policies',
            'ALTER TABLE <t> ENABLE ROW LEVEL SECURITY; add policies scoped to auth.uid().')
    if 'web-ui' in surfaces or 'api' in surfaces:
        auth = bool(cats & {'auth'}) or 'supabase' in ids or 'firebase' in ids or dep_any('passport', 'django-allauth', 'flask-login', 'devise', 'jsonwebtoken', 'jose', 'pyjwt')
        row('auth', 'User login / access control', 'PASS' if auth else 'UNKNOWN', 'Decides who can see or change what.',
            'auth library detected' if auth else 'no auth library detected (may be intentional)', 'Confirm whether the app needs login; record decision.')
        rl = dep_any('express-rate-limit', '@upstash/ratelimit', 'rate-limiter-flexible', 'slowapi', 'django-ratelimit', 'flask-limiter') \
            or text_any(['*.conf', 'nginx.conf'], r'limit_req')
        row('rate-limit', 'Rate limiting (abuse protection)', 'PASS' if rl else 'WARN', 'Stops brute-force logins and API abuse.',
            'rate limiter found' if rl else 'no rate limiting found', 'Add a rate limiter on login and write APIs (or nginx limit_req).')
        headers = dep_any('helmet', '@fastify/helmet', 'django-csp', 'secure') or text_any(['next.config.*'], r'headers\s*\(') \
            or text_any(['*.conf', 'nginx.conf', 'vercel.json', 'netlify.toml', '_headers'], r'Content-Security-Policy|Strict-Transport-Security|X-Content-Type-Options')
        row('security-headers', 'Browser security headers', 'PASS' if headers else 'WARN', 'Blocks click-jacking, sniffing and downgrade attacks.',
            'security headers configured' if headers else 'no security headers found', 'Add HSTS, CSP, X-Content-Type-Options, X-Frame-Options/frame-ancestors.')
    err = bool(ids & {'sentry'}) or dep_any('@bugsnag/js', 'rollbar', '@honeybadger-io/js', 'dd-trace', 'newrelic', 'logrocket')
    if surfaces != ['library']:
        row('error-tracking', 'Error tracking in production', 'PASS' if err else 'WARN', 'You learn about crashes before users complain.',
            'error tracker found' if err else 'no error tracker', 'Add Sentry (or similar) with source maps.')
        logs = bool(ids & {'otel'}) or dep_any('pino', 'winston', 'structlog', 'loguru', 'zap', 'tracing', 'prom-client', 'prometheus-client')
        row('observability', 'Structured logs / metrics', 'PASS' if logs else 'WARN', 'Lets you answer "what happened at 3am?".',
            'logging/metrics library found' if logs else 'only ad-hoc console/print logging found', 'Add structured logging with request IDs.')
    upd = has('.github/dependabot.yml', 'renovate.json', '.renovaterc*', '.github/renovate.json')
    row('dep-updates', 'Automatic dependency security updates', 'PASS' if upd else 'WARN', 'Known-vulnerable packages get patched automatically.',
        'Dependabot/Renovate configured' if upd else 'none configured', 'Add .github/dependabot.yml.')
    staging = has('.env.staging*', '*staging*.y*ml', '*preview*.y*ml') or text_any(['.github/workflows/*'], r'staging|preview') or bool(ids & {'vercel', 'netlify'})
    if surfaces != ['library']:
        row('staging', 'Staging / preview environment', 'PASS' if staging else 'WARN', 'Test real changes somewhere that is not production.',
            'staging/preview signal found' if staging else 'no staging environment signal', 'Create a staging project/database; verification writes go there.')
    row('readme', 'README / run instructions', 'PASS' if has('README*') else 'WARN', 'Anyone (or any agent) can start the project.',
        'README found' if has('README*') else 'missing', 'Add README with install, run and test commands.')
    return rows


def mermaid(comps: list[dict], surfaces: list[str]) -> str:
    by = {}
    for c in comps:
        by.setdefault(c['category'], []).append(c['name'])
    lines = ['flowchart LR', '  user(["User"])']
    def node(nid, label):
        lines.append(f'  {nid}["{label}"]')
    prev = 'user'
    if by.get('edge') or by.get('deploy'):
        node('edge', 'Edge / Hosting: ' + ', '.join(by.get('edge', []) + by.get('deploy', [])))
        lines.append(f'  {prev} --> edge')
        prev = 'edge'
    ui = by.get('frontend', []) + by.get('mobile', []) + by.get('desktop', [])
    if ui:
        node('ui', 'UI: ' + ', '.join(ui[:5]))
        lines.append(f'  {prev} --> ui')
        prev = 'ui'
    if by.get('backend'):
        node('api', 'Server / API: ' + ', '.join(by['backend'][:5]))
        lines.append(f'  {prev} --> api')
        prev = 'api'
    if by.get('auth'):
        node('auth', 'Login: ' + ', '.join(by['auth']))
        lines.append(f'  {prev} --> auth')
    data = by.get('orm', []) + by.get('data', [])
    if data:
        node('data', 'Data: ' + ', '.join(data[:6]))
        lines.append(f'  {prev} --> data')
    if by.get('worker'):
        node('jobs', 'Background jobs: ' + ', '.join(by['worker']))
        lines.append(f'  {prev} --> jobs')
    ext = by.get('payments', []) + by.get('messaging', []) + by.get('ai', [])
    if ext:
        node('ext', 'External services: ' + ', '.join(ext))
        lines.append(f'  {prev} --> ext')
    if prev == 'user' and by.get('language'):
        node('code', 'Code: ' + ', '.join(by['language']))
        lines.append('  user --> code')
    if by.get('observability'):
        node('obs', 'Monitoring: ' + ', '.join(by['observability']))
        lines.append(f'  {prev} -.-> obs')
    return '\n'.join(lines)


def scan(root: Path) -> dict:
    files = walk(root)
    deps = collect_deps(root, files)
    comps = detect_components(root, files, deps)
    ids = {c['id'] for c in comps}
    surfaces = detect_surfaces(ids, files, root)
    env = env_inventory(root, files)
    profiles = sorted({STACK_PROFILE_MAP[i] for i in ids if i in STACK_PROFILE_MAP})
    import test_map
    testing = test_map.scan(root)
    hl = health(root, files, comps, deps, env, surfaces)
    needed = [t for t in ('api', 'db', 'e2e') if t in testing['missing_types']
              and (t != 'e2e' or any(x in surfaces for x in ('web-ui', 'desktop', 'mobile')))
              and (t != 'api' or 'api' in surfaces) and (t != 'db' or any(c['category'] in ('data', 'orm') for c in comps))]
    if testing['test_files']:
        hl.append({'id': 'test-types', 'title': 'Test types that match the app', 'status': 'WARN' if needed else 'PASS',
                   'why': 'Each layer (API, database, end-to-end) needs its own kind of test.',
                   'detail': f"missing: {', '.join(needed)}" if needed else f"{', '.join(testing['types'])} present ({testing['convention']})",
                   'fix': 'Add the missing type at the location TEST-MAP.md suggests.'})
    return {
        'generated_by': 'tools/project_scan.py',
        'scanned': date.today().isoformat(),
        'files_scanned': len(files),
        'surfaces': surfaces,
        'ui_surface': any(s in surfaces for s in ('web-ui', 'mobile', 'desktop')),
        'stack_profiles': profiles,
        'components': comps,
        'env': env,
        'testing': {k: testing[k] for k in ('test_files', 'convention', 'missing_types', 'suites')} | {'types': {t: {k: v for k, v in i.items() if k != 'frameworks'} for t, i in testing['types'].items()}},
        'health': hl,
        'diagram': mermaid(comps, surfaces),
    }


ICON = {'PASS': '✅', 'WARN': '⚠️', 'FAIL': '❌', 'UNKNOWN': '❔'}


def render_health(data: dict, project: str) -> str:
    h = data['health']
    counts = {s: sum(1 for r in h if r['status'] == s) for s in ICON}
    out = [f'# Architecture Health — {project}', '',
           f'Generated by: `python3 tools/project_scan.py` on {data["scanned"]} (deterministic; re-run after stack changes, never hand-edit).', '',
           f'Score: {counts["PASS"]} pass · {counts["WARN"]} warn · {counts["FAIL"]} fail · {counts["UNKNOWN"]} unknown', '',
           '## What this project is made of', '',
           f'- Surfaces: {", ".join(data["surfaces"])}',
           f'- Stack profiles: {", ".join(data["stack_profiles"]) or "none matched"}', '',
           '| Component | Role (plain English) | Evidence |', '|---|---|---|']
    for c in data['components']:
        out.append(f'| {c["name"]} | {c["plain"]} | {"; ".join(c["evidence"][:2])} |')
    out += ['', '## System diagram', '', '```mermaid', data['diagram'], '```', '',
            '## Readiness scorecard (what is missing)', '',
            '| Check | Status | Why it matters | Finding | Fix |', '|---|---|---|---|---|']
    order = {'FAIL': 0, 'UNKNOWN': 1, 'WARN': 2, 'PASS': 3}
    for r in sorted(h, key=lambda r: order[r['status']]):
        out.append(f'| {r["title"]} | {ICON[r["status"]]} {r["status"]} | {r["why"]} | {r["detail"]} | {r["fix"] if r["status"] != "PASS" else "-"} |')
    env = data['env']
    out += ['', '## Environment variables (names only, never values)', '',
            f'- Used in code: {len(env["used"])} · Documented in .env.example: {len(env["declared"])}']
    if env['used_not_declared']:
        out.append(f'- Undocumented: {", ".join(env["used_not_declared"][:20])}')
    if env['public_secret_names']:
        out.append(f'- ❌ Secret-looking names exposed to the browser: {", ".join(env["public_secret_names"])}')
    return '\n'.join(out) + '\n'


def main(argv: list[str]) -> int:
    root = Path(argv[argv.index('--root') + 1]).resolve() if '--root' in argv else Path.cwd()
    data = scan(root)
    if '--json' in argv:
        print(json.dumps(data, indent=2, ensure_ascii=False))
        return 0
    out = root / 'emad-project'
    out.mkdir(exist_ok=True)
    (out / 'STACK.json').write_text(json.dumps(data, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
    (out / 'ARCHITECTURE-HEALTH.md').write_text(render_health(data, root.name), encoding='utf-8')
    import test_map
    (out / 'TEST-MAP.md').write_text(test_map.render(test_map.scan(root), root.name), encoding='utf-8')
    fails = [r['title'] for r in data['health'] if r['status'] == 'FAIL']
    print(f"surfaces={','.join(data['surfaces'])} profiles={','.join(data['stack_profiles']) or '-'} components={len(data['components'])}")
    print(f"wrote {out / 'STACK.json'}, {out / 'ARCHITECTURE-HEALTH.md'} and {out / 'TEST-MAP.md'}")
    if fails:
        print('FAIL rows: ' + '; '.join(fails))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
