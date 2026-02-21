# Enode - Project Progress

**Last Updated:** 2026-02-20  
**Status:** All features working. Multi-account support complete. Bug fixes applied.

---

## Completed

**CLI Scanner (main.py):**
- IMAP-based email scanning with multi-folder support
- Body content parsing and URL extraction
- Confidence scoring (0.2-1.0)
- Rich JSON output format

**Web Application:**
- Gmail OAuth 2.0 integration (popup-based)
- Backend Flask server with Gmail API
- React frontend with graph visualization
- Auto-categorization and risk level mapping
- Real-time scan progress via polling

**Multi-Account Support:**
- Multiple Gmail accounts can be connected simultaneously
- Each account stored separately in Flask session (`session["accounts"]` dict)
- Per-account disconnect functionality
- Sidebar shows all connected accounts with scan buttons
- Scan specific account from sidebar or graph canvas
- Scanning indicator shows which account is being scanned

**Graph Interactions:**
- Camera auto-zoom to center on clicked email node (1.5x zoom)
- Smooth lerp camera animation on focus (exponential ease-out, ~10% per frame) — replaces instant snap
- Camera animation cancelled immediately when user pans or scrolls
- Animated scan button emerges from behind core email node
- Scan button dismissed when user navigates (pan or scroll)
- Scan button hidden when email node already has scanned services
- Progress percentage displayed inside email circle during scan
- Progress stays on scanning node (doesn't jump when clicking other nodes)
- Right-click + drag to pan (left-click for selection only)
- Click detection ignores drags (>5px movement threshold)
- Auto-switch to details panel when clicking nodes

**UI/UX:**
- "Scan" tab renamed to "Info" with app explanation and graph controls
- Remove button moved to top-right of details (below email name)
- ServiceDetail: "Visit Site" button with smart domain detection
- Top bar shows account count instead of single email
- Sidebar Gmail section shows all accounts with per-account controls
- "Add Account" button to connect additional Gmail accounts
- "Disconnect All" to logout from all accounts

---

## Bug Fixes Applied (2026-02-17)

### Duplicate ID Bug
**Problem:** Duplicate key errors (`email-101` appearing twice) causing:
- Scan button appearing on wrong node
- Camera zooming to wrong node
- Nodes overlapping in graph

**Solution:**
- `loadIdCounter()` now derives counter from loaded emails AND services
- `loadEmails()` now deduplicates by email address on load
- `addEmail()` generates ID inside `setEmails` callback (only when actually adding)
- Added `extractIdNumber()` helper to parse IDs like "email-101" or "svc-102-0"

### Node Placement Bug
**Problem:** New nodes spawning far from existing graph or overlapping each other

**Solution:**
- New nodes placed in a circle around centroid of existing nodes
- Single new node: small random offset (±40px)
- Multiple new nodes: distributed evenly in circle (80-120px radius)
- Added duplicate ID guard in `buildGraphData()` with console warning

### Scan Button Position Bug
**Problem:** Scan button staying on old position when clicking different nodes

**Solution:**
- Added `setButtonScreenPos(null)` when clicking email node
- Clears old button position before tracking new node

### Progress Animation Bug
**Problem:** Progress percentage jumping to newly clicked node during scan

**Solution:**
- Added `scanningEmailId` prop to `GraphCanvas`
- `useForceGraph` receives `scanningEmailId` (actual scan target) instead of `focusedEmailId` (user click)
- Progress stays on scanning node even when user clicks other nodes

### Scan Results Not Showing Bug
**Problem:** Scan completing but no services appearing in graph

**Solution:**
- Added `scanTargetEmailIdRef` and `emailsRef` refs for async callback access
- `importScanResults` now uses refs instead of stale closure values
- Added sync effects to keep refs updated with state
- Added debug logging for scan completion and import

---

## Current State

| Feature | Status |
|---------|--------|
| Gmail OAuth | ✅ Working |
| Email scan | ✅ Complete |
| Visualization | ✅ Working |
| Persistence | ✅ Working (survives refresh) |
| Graph interactions | ✅ Working |
| Smooth zoom animation | ✅ Working |
| Scan button state logic | ✅ Working (hidden when scanned, dismissed on navigate) |
| Multiple Gmail accounts | ✅ Working |
| Progress animation | ✅ Working |
| Scan results import | ✅ Working |
| Non-Gmail emails | ❌ NOT SUPPORTED (by design) |

---

## Backend Endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/auth/login` | GET | Start OAuth flow |
| `/auth/callback` | GET | Handle OAuth callback, stores in `session["accounts"][email]` |
| `/auth/status` | GET | Returns `{accounts: [email1, email2]}` |
| `/auth/disconnect/<email>` | POST | Disconnect specific account |
| `/auth/logout` | POST | Disconnect all accounts |
| `/api/scan` | POST | Start scan, accepts `{email: "..."}` param |
| `/api/scan/<id>` | GET | Get scan progress |
| `/api/scan/<id>/results` | GET | Get scan results |

---

## Storage

**Browser localStorage:**
- `enode_emails` - Saved email identities
- `enode_services` - Scanned services  
- `enode_id_counter` - ID counter for new items

**Backend Flask session:**
- `session["accounts"]` - Dict of `{email: credentials}`

Both cleared on logout.

---

## Technical Notes

### ID Generation
- Email IDs: `email-{counter}` (e.g., `email-101`)
- Service IDs: `svc-{counter}-{index}` (e.g., `svc-102-0`)
- Counter derived from loaded data to prevent duplicates

### Async State Access Pattern
When accessing state in async callbacks (like `setInterval`), use refs to avoid stale closures:
```javascript
const myStateRef = useRef<MyState>(initialValue);
useEffect(() => { myStateRef.current = myState; }, [myState]);
// In async callback, use myStateRef.current
```

---

## Next Steps

1. Add export functionality (CSV/JSON)
2. Improve service domain detection
3. Add scan history per account
4. Consider IMAP support for non-Gmail providers (future)
