# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: auth-workspaces.spec.ts >> sign-up, onboarding, workspace create, and invite accept flow
- Location: e2e/auth-workspaces.spec.ts:17:1

# Error details

```
Test timeout of 30000ms exceeded.
```

# Page snapshot

```yaml
- generic [active] [ref=e1]:
  - banner [ref=e2]:
    - navigation "Primary navigation" [ref=e3]:
      - link "PollPulse" [ref=e4] [cursor=pointer]:
        - /url: /
      - generic [ref=e9]:
        - link "Join with code" [ref=e10] [cursor=pointer]:
          - /url: /join
        - link "My polls" [ref=e15] [cursor=pointer]:
          - /url: /dashboard
        - 'button "Switch theme (current: system)" [ref=e22] [cursor=pointer]'
        - link "Sign in" [ref=e29] [cursor=pointer]:
          - /url: /sign-in
  - main [ref=e35]:
    - generic [ref=e36]:
      - generic [ref=e37]:
        - heading "Sign in to PollPulse" [level=1] [ref=e38]
        - paragraph [ref=e39]: Manage your polls or vote in login-required polls.
      - generic [ref=e40]:
        - generic [ref=e41]:
          - generic [ref=e42]: Email
          - textbox "Email" [ref=e43]:
            - /placeholder: you@example.com
        - generic [ref=e44]:
          - generic [ref=e45]: Display name (optional)
          - textbox "Display name (optional)" [ref=e46]:
            - /placeholder: Alex
        - button "Continue with Email" [ref=e47] [cursor=pointer]
  - contentinfo [ref=e48]:
    - generic [ref=e49]:
      - generic [ref=e50]: PollPulse — Real-time polling
      - generic [ref=e51]:
        - link "Create" [ref=e52] [cursor=pointer]:
          - /url: /
        - link "Join" [ref=e53] [cursor=pointer]:
          - /url: /join
        - link "API Docs" [ref=e54] [cursor=pointer]:
          - /url: /docs
  - alert [ref=e55]
```