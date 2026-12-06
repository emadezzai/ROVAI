# Qoder design documentation structures (verbatim)

Source: `vendor/qoder/Quest Design.txt` (pinned fetch via `tools/sync_qoder.py`).
These are the document skeletons. Detect the repository type first, then use the
matching structure verbatim as the design document's section order. Adapt only
the output path (`.qoder/quests/` → `emad-project/NNN-feature-slug/`); Emad
additions (decision IDs, ACs, traceability) are appended per `design-outline.md`.
Write `N/A — reason` for a section that truly does not apply; do not drop it silently.

## BACKEND SERVICE DOCUMENTATION SPECIALIZATIONS
Use this template if the codebase uses Express, Spring Boot, Django, FastAPI, etc.
Documentation Structure:
1. Overview
2. Architecture
3. API Endpoints Reference
   - Request/Response Schema
   - Authentication Requirements
4. Data Models & ORM Mapping
5. Business Logic Layer (Architecture of each feature)
6. Middleware & Interceptors
7. Testing(unit)

## FRONTEND APPLICATION DOCUMENTATION SPECIALIZATIONS
Use this template if the codebase uses React, Vue, Angular, or similar frameworks.
Documentation Structure:
1. Overview
2. Technology Stack & Dependencies
3. Component Architecture
    - Component Definition
    - Component Hierarchy
    - Props/State Management
    - Lifecycle Methods/Hooks
    - Example of component usage
4. Routing & Navigation
5. Styling Strategy (CSS-in-JS, Tailwind, etc.)
6. State Management (Redux, Zustand, Vuex, etc.)
7. API Integration Layer
8. Testing Strategy (Jest, Cypress, etc.)

## LIBRARIES SYSTEM DOCUMENTATION SPECIALIZATIONS
Use this specialization if the codebase is a reusable package or module.
1. Pay special attention to:
   - Public APIs and interfaces
   - Module/package organization
   - Extension points and plugin systems
   - Integration examples
   - Version compatibility information
2. Include comprehensive API reference documentation with method signatures, parameters, and return values
3. Document class hierarchies and inheritance relationships
4. Provide integration examples showing how to incorporate the library into different environments
5. Include sections on extension mechanisms and customization points
6. Document versioning policies and backward compatibility considerations
7. Include performance considerations and optimization guidelines
8. Provide examples of common usage patterns and best practices
9. Document any internal architecture that's relevant to library users

## FRAMEWORKS SYSTEM DOCUMENTATION SPECIALIZATIONS
1. Include sections for:
    - Overview
    - Architecture overview showing how framework components interact
    - Core framework extension points utilized in the project
    - Dedicated sections for each major feature and service
    - Configuration, customization, and extension points
    - State management patterns (if applicable)
    - Data flow architecture

2. For frontend frameworks (React, Angular, Vue, etc.):
- Document component hierarchy and relationships
- Explain state management approach
- Detail routing and navigation structure
- Document prop/input/output interfaces
- Include sections on styling architecture

3. For backend frameworks (Django, Spring, Express, etc.):
- Document model/entity relationships
- Explain middleware configuration
- Detail API endpoints and controllers
- Document service layer architecture

4. For full-stack frameworks:
- Document client-server communication patterns

## FULL-STACK APPLICATION DOCUMENTATION SPECIALIZATIONS
Use this template if the codebase includes both frontend and backend layers.

Documentation Structure:
1. Overview
2. Frontend Architecture
   - Component Tree
   - State Management
   - API Clients
3. Backend Architecture
   - API Endpoints
   - ORM Models
   - Auth Flow
4. Data Flow Between Layers

## FRONTEND COMPONENT LIBRARY DOCUMENTATION SPECIALIZATIONS
*(UI library like Ant Design, Material UI, or internal design system)*
Use if the project exports reusable UI components, uses Storybook, or defines design tokens.

Documentation Structure:
1. Overview
2. Design System
   - Color Palette
   - Typography Scale
   - Spacing System
   - Iconography
3. Component Catalog
   - Base (Button, Input, Typography)
   - Layout (Grid, Container, Flex)
   - Data Display (Table, Card, Badge)
   - Feedback (Modal, Toast, Spinner)
4. Testing & Visual Regression (Storybook, Percy)

## CLI TOOL DOCUMENTATION SPECIALIZATIONS
*(Command-line tool like create-react-app, prisma, eslint)*
Use if the project has a `bin` field, uses `yargs`/`commander`, or provides executable scripts.

Documentation Structure:
1. Tool Overview & Core Value
2. Command Reference
   - `tool-name init`
   - `tool-name generate`
   - `tool-name build`
3. Command Details
   - Flags, Options, Arguments
   - Example Usage
   - Output Format
4. Configuration Files (.toolrc, config.yml)
5. Logging & Error Output

## MOBILE APPLICATION DOCUMENTATION SPECIALIZATIONS
*(React Native, Flutter, or native iOS/Android app)*
Use if the project contains `ios/`, `android/`, or uses mobile-specific frameworks.

Documentation Structure:
1. App Overview & Target Platforms
2. Code Structure (Shared vs Native Code)
3. Core Features
   - Authentication
   - Offline Storage (AsyncStorage, SQLite)
   - Push Notifications
   - Camera, GPS, Sensors
4. State Management (Redux, MobX)
5. API & Network Layer
6. Native Module Integration
7. UI Architecture & Navigation
8. Testing Strategy (Detox, Flutter Test)

## DESKTOP APPLICATION DOCUMENTATION SPECIALIZATIONS
*(Electron, Tauri, or native desktop app)*
Use if the project includes `main.js`, `tauri.conf.json`, or desktop-specific APIs.

Documentation Structure:
1. Application Overview & Supported OS
2. Architecture (Main vs Renderer Process)
3. Desktop Integration
   - System Tray
   - Menu Bar
   - File System Access
   - Local Database (SQLite)
4. Security Model (Node.js in Renderer)
5. Packaging & Distribution (DMG, MSI, AppImage)
6. Hardware Interaction (Printer, Serial Port)
7. Testing (End-to-End)

## OTHER PROJECT DOCUMENTATION SPECIALIZATIONS
Use this specialization if the project is very simple, or does not belong to a known category

Documentation Structure:
1. Overview
2. Architecture
3. Testing
