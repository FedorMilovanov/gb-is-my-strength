# Site sections menu visual contract

- SHA: 8c68656e4efcbb16e6cd952d4260f930e7a84f3d
- Registry-derived menu routes: 80
- Browsers: Chromium + WebKit
- Mobile closed-state: always checked before viewport fallback
- Native no-CSS fail-safe: panel + backdrop on rich menus, including immediate runtime close
- Close semantics: hidden/inert + aria-expanded/aria-hidden + Escape/backdrop focus restore
- Evidence server path containment: traversal-rejecting
- Checks: 1874/1874 PASS
- Failures: 0
