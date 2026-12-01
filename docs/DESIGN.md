---
version: alpha
name: Smart Pharmacy
description: A Vietnamese pharmacy discovery and direct-contact platform, anchored by a practical location search.
colors:
  primary: "#0D7480"
  primary-hover: "#095C66"
  background: "#F7F9FA"
  surface: "#ECF0F2"
  ink: "#1F3038"
  muted: "#5D6B72"
  white: "#FFFFFF"
  border: "#D9E1E4"
  success: "#26734D"
  danger: "#A63A37"
typography:
  sans:
    fontFamily: "Be Vietnam Pro, system-ui, sans-serif"
rounded:
  DEFAULT: "1.125rem"
  sm: "0.5rem"
  md: "0.75rem"
  lg: "1.125rem"
spacing:
  section-gap: "6rem"
  page-max: "80rem"
components:
  button: { }
  card: { }
  field: { }
  pharmacy-result: { }
  conversation-list: { }
  message-composer: { }
---

# Smart Pharmacy Design System

## Overview

### Creative North Star

The pharmacy counter translated into a digital service: a clear place to ask where to go and how to contact the people there. The search UI is the hero's main visual, rather than a generic illustration or a dashboard.

### Product context and register

- **Audience and primary job:** Vietnamese customers looking for a suitable nearby pharmacy; pharmacy owners offering a direct contact channel. The primary action is finding a pharmacy.
- **Target market(s) and evidence:** Vietnamese language was requested in the product brief. Geography and legal jurisdiction are not specified.
- **Locale(s) and language policy:** Vietnamese (`vi`); use natural Vietnamese UI copy, preserve user-entered Vietnamese text and browser locale behavior.
- **Usage scene:** Mobile-first location lookup and direct contact, with desktop support for browsing conversations.
- **Register:** Public discovery and messaging product; account screens remain simple and role-aware.
- **Memorable signature:** A visible search interface connects location, pharmacy choice and direct contact.
- **Restraint:** No medication advice, symptom diagnosis, ecommerce, inventory, fabricated ratings or stock activity claims.
- **Anti-references:** Hospital administration dashboards, ecommerce checkout, generic social messaging, clinical claims without evidence.
- **Token ownership/runtime mapping:** This file mirrors the canonical CSS custom properties in `styles.css`; no generator is used. Keep both in sync by review.

## Colors

The interface is mostly frost-white and slate. Pharmacy teal is reserved for primary actions and focus. Muted text supports secondary details; status is always named and never communicated by color alone. No dark mode is defined yet.

## Typography

Be Vietnam Pro is used at weights 400, 500, 600, and 700 for both display and interface text, with system fallbacks. Body copy is 16–18px; secondary content is at least 14px. Use sentence case and clear Vietnamese labels.

## Layout

Content is capped at 1280px with consistent outer gutters. A 12-column desktop grid collapses to a single column on phones. Search and messaging keep the next action visible at narrow widths; safe areas are respected around mobile actions.

## Elevation & Depth

Hierarchy comes from white surfaces, one-pixel slate borders and occasional restrained shadow on overlays. No glass, blur or decorative gradient.

## Shapes

Cards use a 20px radius, fields 12px and primary controls 12px. Borders are subtle and consistent.

## Components

### Foundational visual states

Controls support default, hover, focus-visible, pressed, disabled and busy states. Service data has loading, empty, disconnected, failure and retry states. Reduced motion removes nonessential transitions.

### Buttons and actions

One teal primary action per decision area; secondary actions use a white surface and border. Important targets are at least 44px high. Busy labels retain control dimensions.

### Navigation and data display

Top navigation is compact. Pharmacy result cards display only fields returned by the service. Messenger uses a conversation list and a separately addressable conversation view on mobile.

### Forms and overlays

Visible labels, inline errors, file validation before preview, explicit upload progress and retry/cancel. Image lightbox supports Escape and focusable close controls.

### Iconography

Text labels remain visible for navigation and important actions. No unlabeled custom icons are required.

### Motion

Short opacity/position changes support navigation and hover, never indicate data success. Honor reduced motion.

### Content and data visualization

Plain Vietnamese, action labels that say what happens, no diagnoses, prescription advice, invented evidence or sample data.

## Do's and Don'ts

- **Do:** explain whether a result or message came from the connected service.
- **Do:** keep search and contact actions easy to reach on a phone.
- **Don't:** imply a medicine recommendation or clinical assessment.
- **Don't:** show pharmacy details, availability, ratings or upload success unless returned by the service.
