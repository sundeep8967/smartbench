# Graph Report - smartbench-hello.smartbench  (2026-09-26)

## Corpus Check
- cluster-only mode — file stats not available

## Summary
- 1699 nodes · 5530 edges · 91 communities (82 shown, 9 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 21 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `68b48935`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Community 0
- Community 1
- Community 2
- Community 3
- Community 4
- Community 5
- Community 6
- Community 7
- Community 8
- Community 9
- Community 10
- Community 11
- Community 12
- Community 13
- Community 14
- Community 15
- Community 16
- Community 17
- Community 18
- Community 19
- Community 20
- Community 21
- Community 22
- Community 23
- Community 24
- Community 25
- Community 26
- Community 27
- Community 28
- Community 29
- Community 30
- Community 31
- Community 32
- Community 33
- Community 34
- Community 35
- Community 36
- Community 37
- Community 38
- Community 39
- Community 40
- Community 41
- Community 42
- Community 43
- Community 44
- Community 45
- Community 46
- Community 47
- Community 48
- Community 49
- Community 50
- Community 51
- Community 52
- Community 53
- Community 54
- Community 55
- Community 56
- Community 57
- Community 58
- Community 59
- Community 60
- Community 61
- Community 62
- Community 63
- Community 64
- Community 65
- Community 66
- Community 67
- Community 68
- Community 69
- Community 70
- Community 71
- Community 72
- Community 73
- Community 74
- Community 75
- Community 76
- Community 77
- Community 78
- Community 79
- Community 80
- Community 81
- Community 82
- Community 83
- Community 84
- Community 85
- Community 86
- Community 87
- Community 88

## God Nodes (most connected - your core abstractions)
1. `createClient()` - 242 edges
2. `next` - 211 edges
3. `createAdminClient()` - 164 edges
4. `react` - 152 edges
5. `lucide-react` - 127 edges
6. `useToast()` - 126 edges
7. `getTenantContext()` - 121 edges
8. `Button` - 100 edges
9. `cn()` - 77 edges
10. `Card` - 65 edges

## Surprising Connections (you probably didn't know these)
- `UserManagement()` --indirect_call--> `fetcher()`  [INFERRED]
  src/components/admin/user-management.tsx → src/lib/swr-fetcher.ts
- `UsersView()` --indirect_call--> `fetcher()`  [INFERRED]
  src/components/admin/user-management.tsx → src/lib/swr-fetcher.ts
- `GET()` --calls--> `createClient()`  [EXTRACTED]
  src/app/api/admin/bookings-list/route.ts → src/lib/supabase/server.ts
- `GET()` --calls--> `createClient()`  [EXTRACTED]
  src/app/api/admin/disputes/route.ts → src/lib/supabase/server.ts
- `POST()` --calls--> `createClient()`  [EXTRACTED]
  src/app/api/admin/retention/archive/route.ts → src/lib/supabase/server.ts

## Import Cycles
- None detected.

## Communities (91 total, 9 thin omitted)

### Community 0 - "Community 0"
Cohesion: 0.06
Nodes (37): GET(), POST(), GET(), DELETE(), PATCH(), GET(), POST(), POST() (+29 more)

### Community 1 - "Community 1"
Cohesion: 0.13
Nodes (32): NOTE: Intentionally do NOT call requestSubmit() here., TabType, BankingPayoutsTabProps, DelegationModal(), DelegationModalProps, ROLE_MAP, TeamMembersTabProps, TYPE_META (+24 more)

### Community 2 - "Community 2"
Cohesion: 0.11
Nodes (33): Policy, BankingPayoutsTab(), BreakLunchPolicyForm(), BreakLunchPolicyFormProps, BreakRule, TEMPLATES, buildFormValues(), LenderPoliciesForm() (+25 more)

### Community 3 - "Community 3"
Cohesion: 0.07
Nodes (40): resend, @sendgrid/mail, GET(), GET(), dynamic, GET(), GET(), logSystemEvent() (+32 more)

### Community 4 - "Community 4"
Cohesion: 0.07
Nodes (39): tz-lookup, POST(), GET(), PATCH(), verifyAdmin(), POST(), POST(), splitDelimited() (+31 more)

### Community 5 - "Community 5"
Cohesion: 0.07
Nodes (33): GET(), GET(), POST(), verifySuperAdmin(), POST(), GET(), GET(), isSuperAdmin() (+25 more)

### Community 6 - "Community 6"
Cohesion: 0.07
Nodes (20): next, POST(), GET(), verifySuperAdmin(), POST(), GET(), verifySuperAdmin(), POST() (+12 more)

### Community 7 - "Community 7"
Cohesion: 0.05
Nodes (41): author, bugs, url, description, directories, doc, engines, node (+33 more)

### Community 8 - "Community 8"
Cohesion: 0.05
Nodes (44): dependencies, class-variance-authority, clsx, date-fns, dinero.js, framer-motion, idb, lucide-react (+36 more)

### Community 9 - "Community 9"
Cohesion: 0.08
Nodes (36): CartPage(), resendInviteAction(), EmployeeMember, Invitation, Metrics, CompanyProfileTab(), CompanyProfileTabProps, DeleteAccountModal() (+28 more)

### Community 10 - "Community 10"
Cohesion: 0.09
Nodes (23): ConfirmTarget, formatRelative(), GodModePage(), GodModeUser, AllTable(), DateCell(), fmtDate(), fmtMoney() (+15 more)

### Community 12 - "Community 12"
Cohesion: 0.07
Nodes (22): ref_fs, papaparse, ref_path, ref_playwright, @vitejs/plugin-react, { chromium }, path, envProd (+14 more)

### Community 13 - "Community 13"
Cohesion: 0.08
Nodes (24): @supabase/ssr, IMPORTANT: Do NOT run code between createServerClient and getUser()., updateSession(), config, proxy(), CompositeTypes, Constants, Database (+16 more)

### Community 14 - "Community 14"
Cohesion: 0.07
Nodes (18): @supabase/supabase-js, GET(), POST(), verifySuperAdmin(), dynamic, GET(), dynamic, GET() (+10 more)

### Community 15 - "Community 15"
Cohesion: 0.10
Nodes (20): lucide-react, @stripe/react-stripe-js, @stripe/stripe-js, CheckoutContent(), SameDaySlaModalProps, CheckoutProgressBar(), CheckoutProgressBarProps, STEPS (+12 more)

### Community 16 - "Community 16"
Cohesion: 0.10
Nodes (21): @radix-ui/react-accordion, @radix-ui/react-radio-group, @radix-ui/react-slider, Avatar(), formatPrivacyName(), formatRate(), getInitials(), MarketplacePage() (+13 more)

### Community 17 - "Community 17"
Cohesion: 0.12
Nodes (17): stripe, vitest, POST(), stripe, { mockCapture }, POST(), stripe, POST() (+9 more)

### Community 18 - "Community 18"
Cohesion: 0.15
Nodes (19): swr, EvidenceViewPage(), formatCurrency(), SuperAdminPage(), FinancialsPage(), Transaction, CompanyManagement(), fmtDate() (+11 more)

### Community 19 - "Community 19"
Cohesion: 0.10
Nodes (20): EmployeeProfileUnifiedPage(), InsurancePage(), getGroup(), Notification, NotificationsPage(), timeAgo(), ChannelPref, NOTIFICATION_SECTIONS (+12 more)

### Community 20 - "Community 20"
Cohesion: 0.10
Nodes (26): collections, dataclasses, os, Path, pathlib, determine_domain(), Diagram, extract_diagram_type() (+18 more)

### Community 21 - "Community 21"
Cohesion: 0.12
Nodes (14): react, WorkerAvailabilityCalendar(), StripeStatus, AdminRateControlsCard, AdminRateControlsCardProps, AdminRateControlsRef, AddressComponents, AddressInput() (+6 more)

### Community 22 - "Community 22"
Cohesion: 0.16
Nodes (13): ProjectDetailPage(), Worker, DayStatus, getMonthDays(), MONTHS, BulkInviteEmployeeForm(), BulkInviteEmployeeFormProps, CardContent (+5 more)

### Community 23 - "Community 23"
Cohesion: 0.13
Nodes (21): @radix-ui/react-avatar, @radix-ui/react-switch, @radix-ui/react-tabs, Avatar, AvatarFallback, AvatarImage, DialogOverlay, DropdownMenuCheckboxItem (+13 more)

### Community 24 - "Community 24"
Cohesion: 0.14
Nodes (19): CartItemCard(), CartItemCardProps, Avatar(), formatPrivacyName(), formatRate(), getInitials(), MarketplaceWorkerCard, MarketplaceWorkerCardProps (+11 more)

### Community 25 - "Community 25"
Cohesion: 0.16
Nodes (20): ref_crypto, metadata, SameDaySlaPage(), acceptLongTermSlaAction(), acceptSameDaySlaAction(), getLongTermSlaTemplateAction(), getSameDaySlaTemplateAction(), resolveTargetWorker() (+12 more)

### Community 26 - "Community 26"
Cohesion: 0.12
Nodes (11): metadata, metadata, Footer(), NavBar(), metadata, upcomingStates, metadata, metadata (+3 more)

### Community 27 - "Community 27"
Cohesion: 0.14
Nodes (14): WorkerSearchPage(), StripeSetupAlert(), Header(), routeConfig, mainNav, Sidebar(), supervisorNav, workerNav (+6 more)

### Community 28 - "Community 28"
Cohesion: 0.15
Nodes (10): GET(), PATCH(), DELETE(), GET(), PATCH(), POST(), POST(), GET() (+2 more)

### Community 29 - "Community 29"
Cohesion: 0.12
Nodes (20): ActiveBooking, BREAK_LABEL_MAP, BreakPolicy, BreakSection, calcManualHours(), calcShiftHours(), DEFAULT_POLICY, EditTimeDialog() (+12 more)

### Community 30 - "Community 30"
Cohesion: 0.10
Nodes (19): aliases, components, hooks, lib, ui, utils, iconLibrary, registries (+11 more)

### Community 31 - "Community 31"
Cohesion: 0.19
Nodes (12): dinero.js, POST(), GET(), POST(), dynamic, GET(), GET(), PATCH() (+4 more)

### Community 32 - "Community 32"
Cohesion: 0.22
Nodes (12): stripe, classifyAndComputeSla(), computeClockStart(), computeEarliestPossibleArrival(), getUTCForLocalTime(), isDuringQuietHours(), localDateStr(), localHour() (+4 more)

### Community 33 - "Community 33"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 34 - "Community 34"
Cohesion: 0.11
Nodes (18): devDependencies, eslint, eslint-config-next, jsdom, postcss, tailwindcss, @tailwindcss/postcss, @testing-library/dom (+10 more)

### Community 35 - "Community 35"
Cohesion: 0.16
Nodes (12): @radix-ui/react-popover, react-day-picker, QuickCalendarPopover(), QuickCalendarPopoverProps, buttonVariants, Calendar(), CalendarProps, DatePicker() (+4 more)

### Community 36 - "Community 36"
Cohesion: 0.14
Nodes (15): ActivePolicyCard(), ALL_CARRIERS, ALL_TYPES, AutoFields(), CGLFields(), defaultPolicyForm(), formatCurrencyInput(), getPolicyStatus() (+7 more)

### Community 37 - "Community 37"
Cohesion: 0.12
Nodes (13): src_app_globals, inter, metadata, ImpersonationBanner(), Providers(), Toaster(), src_components_ui_tooltip_tooltipprovider, CompanyInfo (+5 more)

### Community 38 - "Community 38"
Cohesion: 0.16
Nodes (13): CapabilitiesSection(), CapTab, FaqAccordionItem(), WorkerCard, WorkerMarquee(), workers, FaqItem, faqs (+5 more)

### Community 39 - "Community 39"
Cohesion: 0.13
Nodes (14): react-dom, Alert, AnalyticsData, AnalyticsPage(), BarChart(), ChartMetric, ChartPoint, fmt() (+6 more)

### Community 40 - "Community 40"
Cohesion: 0.18
Nodes (12): EmployeesPage(), OnboardingLayout(), EditEmployeeDialog(), AuthContext, AuthContextType, AuthProvider(), TestComponent(), useAuth() (+4 more)

### Community 41 - "Community 41"
Cohesion: 0.16
Nodes (11): getWorkerRolesAction(), CredentialItem, CredentialSection(), Certification, CredentialsProfileTab(), initialize(), CredentialsProfileTabProps, TYPE_LABELS (+3 more)

### Community 42 - "Community 42"
Cohesion: 0.17
Nodes (10): clsx, @radix-ui/react-separator, tailwind-merge, POST(), Separator, getCurrentUserRole(), Role, verifyRole() (+2 more)

### Community 43 - "Community 43"
Cohesion: 0.25
Nodes (11): POST(), POST(), badRequest(), error(), notFound(), success(), unauthorized(), CreateCompanyParams (+3 more)

### Community 44 - "Community 44"
Cohesion: 0.16
Nodes (13): formatPhoneNumber(), GeneralProfileTab(), GeneralProfileTabProps, Language, src_components_ui_select_selectgroup, SelectLabel, SelectSeparator, ALL_AVAILABLE_LANGUAGES (+5 more)

### Community 45 - "Community 45"
Cohesion: 0.20
Nodes (13): idb, captureGps(), mockActiveShift, mockBooking, TimeClockClient(), clearPendingActions(), getDb(), getPendingActions() (+5 more)

### Community 46 - "Community 46"
Cohesion: 0.17
Nodes (10): BetaAccessManager(), SubscriptionData, SubscriptionManagement(), CredentialSectionProps, TRADE_CERT_ISSUERS, TRAINING_CERT_ISSUERS, US_STATES, Badge() (+2 more)

### Community 47 - "Community 47"
Cohesion: 0.19
Nodes (8): framer-motion, @testing-library/react, mockPush, OnboardingCard(), OnboardingCardProps, ProgressIndicator(), ProgressIndicatorProps, steps

### Community 48 - "Community 48"
Cohesion: 0.14
Nodes (10): BookingTimeline(), iconMap, EmailProviderManager(), EmailProviderState, Provider, PROVIDERS, CheckoutOrderSummary(), CheckoutOrderSummaryProps (+2 more)

### Community 49 - "Community 49"
Cohesion: 0.23
Nodes (11): class-variance-authority, @radix-ui/react-toast, Toast, ToastActionElement, ToastClose, ToastDescription, ToastProps, src_components_ui_toast_toastprovider (+3 more)

### Community 50 - "Community 50"
Cohesion: 0.23
Nodes (11): bulkDeleteProjectsAction(), bulkImportProjectsAction(), ProjectsPage(), BulkDeleteProjectsDialog(), CreateProjectDialog(), DeleteProjectButton(), EditProjectDialog(), formatAddress() (+3 more)

### Community 51 - "Community 51"
Cohesion: 0.17
Nodes (8): FaqAccordion(), FaqItem, faqs, metadata, metadata, src_app_marketing_styles_nav_active, src_app_marketing_styles_pages, src_app_marketing_styles_styles

### Community 52 - "Community 52"
Cohesion: 0.18
Nodes (8): @radix-ui/react-tooltip, EXPERIENCE_OPTIONS, JobProfileTabProps, RoleItem, SpecialtyItem, TradeItem, WorkerRoleState, TooltipContent

### Community 53 - "Community 53"
Cohesion: 0.27
Nodes (8): calculateDistance(), GET(), NOTE: lender_company_name is intentionally WITHHELD until booking is confirmed, mockRpc, DELETE(), evaluateAndSaveCompanyCompliance(), PATCH(), POST()

### Community 54 - "Community 54"
Cohesion: 0.27
Nodes (9): getLongTermSlaStatusAction(), getSameDaySlaStatusAction(), MarketplaceSettingsTab(), clampNoticeHours(), formatTimeDisplay12h(), MarketplacePreferencesTab(), MarketplacePreferencesTabProps, numberToTimeString() (+1 more)

### Community 55 - "Community 55"
Cohesion: 0.24
Nodes (7): BookingsPage(), CheckKey, COI_CHECKS, CoiVerificationModal(), CoiVerificationModalProps, useCountdown(), src_components_ui_dropdown_menu_dropdownmenu

### Community 56 - "Community 56"
Cohesion: 0.22
Nodes (7): FaqItem, faqs, metadata, policies, trades, trustCards, useCases

### Community 57 - "Community 57"
Cohesion: 0.22
Nodes (5): date-fns, LogLevel, LogService, SystemLog, SystemMonitoring()

### Community 58 - "Community 58"
Cohesion: 0.25
Nodes (6): PublicWorkerProfilePage(), PixelatedImage(), PixelatedImageProps, ToastAction, src_components_ui_tooltip_tooltip, src_components_ui_tooltip_tooltiptrigger

### Community 59 - "Community 59"
Cohesion: 0.25
Nodes (6): FaqItem, faqs, metadata, roles, steps, trustCards

### Community 60 - "Community 60"
Cohesion: 0.43
Nodes (6): POST(), calculateOvertime(), calculatePayWithOvertime(), OtTermsSnapshot, OvertimeResult, TimePeriod

### Community 61 - "Community 61"
Cohesion: 0.43
Nodes (7): cleanName(), Conversation, formatTime(), getInitial(), Message, MessagesPage(), timeAgo()

### Community 62 - "Community 62"
Cohesion: 0.29
Nodes (6): PermissionRow, PERMISSIONS_BY_ROLE, PermissionSection, RoleDef, ROLES, RolesMatrixTab()

### Community 63 - "Community 63"
Cohesion: 0.29
Nodes (5): TimeEntry, TimesheetsPage(), DisputeChatModal(), TablePagination(), TablePaginationProps

### Community 64 - "Community 64"
Cohesion: 0.29
Nodes (5): allPosts, BlogClient(), tabs, featuredCards, metadata

### Community 65 - "Community 65"
Cohesion: 0.25
Nodes (5): NavBarProps, benefits, controlFeatures, metadata, whenToList

### Community 66 - "Community 66"
Cohesion: 0.25
Nodes (6): cities, metadata, steps, trades, trustCards, whyChoose

### Community 67 - "Community 67"
Cohesion: 0.29
Nodes (5): FaqItem, faqs, metadata, mnCities, roles

### Community 68 - "Community 68"
Cohesion: 0.29
Nodes (5): FaqItem, faqs, listingTypes, metadata, protections

### Community 69 - "Community 69"
Cohesion: 0.32
Nodes (6): BookingDetailModal(), BookingsManagement(), DateCell(), fmtDate(), fmtMoney(), fmtRate()

### Community 70 - "Community 70"
Cohesion: 0.29
Nodes (5): cities, metadata, roles, steps, trustCards

### Community 71 - "Community 71"
Cohesion: 0.29
Nodes (5): bookingTypes, metadata, realities, steps, trustItems

### Community 72 - "Community 72"
Cohesion: 0.29
Nodes (5): controlFeatures, metadata, retentionBenefits, trustCards, whenToLend

### Community 73 - "Community 73"
Cohesion: 0.33
Nodes (4): FaqItem, faqs, metadata, useCases

### Community 74 - "Community 74"
Cohesion: 0.33
Nodes (4): FaqItem, faqs, metadata, useCases

### Community 75 - "Community 75"
Cohesion: 0.29
Nodes (6): EndBookingModal(), IncidentType, Props, NOTE: In a full implementation we would upload photos to Supabase Storage here…, Severity, Step

### Community 76 - "Community 76"
Cohesion: 0.33
Nodes (6): scripts, build, dev, lint, start, test

### Community 77 - "Community 77"
Cohesion: 0.40
Nodes (3): metadata, EmailForm(), src_app_marketing_styles_coming_soon

### Community 78 - "Community 78"
Cohesion: 0.40
Nodes (3): ContactForm(), metadata, src_app_marketing_styles_contact_us

### Community 79 - "Community 79"
Cohesion: 0.33
Nodes (4): chapters, metadata, metrics, practiceItems

### Community 80 - "Community 80"
Cohesion: 0.33
Nodes (4): lendingBenefits, metadata, protections, steps

### Community 81 - "Community 81"
Cohesion: 0.33
Nodes (4): certs, metadata, roles, specialties

### Community 82 - "Community 82"
Cohesion: 0.40
Nodes (4): @react-google-maps/api, containerStyle, libraries, StaticMap()

## Knowledge Gaps
- **491 isolated node(s):** `TenantContext`, `TabType`, `BankingPayoutsTabProps`, `DelegationModalProps`, `TeamMembersTabProps` (+486 more)
  These have ≤1 connection - possible missing edges. (Counts symbols only; 656 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **9 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `next` connect `Community 6` to `Community 0`, `Community 1`, `Community 2`, `Community 3`, `Community 4`, `Community 5`, `Community 7`, `Community 9`, `Community 10`, `Community 12`, `Community 13`, `Community 14`, `Community 15`, `Community 16`, `Community 17`, `Community 18`, `Community 19`, `Community 21`, `Community 22`, `Community 24`, `Community 25`, `Community 26`, `Community 27`, `Community 28`, `Community 31`, `Community 32`, `Community 37`, `Community 38`, `Community 39`, `Community 40`, `Community 42`, `Community 43`, `Community 47`, `Community 48`, `Community 50`, `Community 51`, `Community 53`, `Community 56`, `Community 58`, `Community 59`, `Community 60`, `Community 64`, `Community 65`, `Community 66`, `Community 67`, `Community 68`, `Community 70`, `Community 71`, `Community 72`, `Community 73`, `Community 74`, `Community 77`, `Community 78`, `Community 79`, `Community 80`, `Community 81`?**
  _High betweenness centrality (0.333) - this node is a cross-community bridge._
- **Why does `react` connect `Community 21` to `Community 1`, `Community 2`, `Community 6`, `Community 7`, `Community 9`, `Community 10`, `Community 15`, `Community 16`, `Community 18`, `Community 19`, `Community 22`, `Community 23`, `Community 24`, `Community 27`, `Community 29`, `Community 35`, `Community 36`, `Community 37`, `Community 38`, `Community 39`, `Community 40`, `Community 41`, `Community 42`, `Community 44`, `Community 46`, `Community 47`, `Community 48`, `Community 49`, `Community 50`, `Community 51`, `Community 52`, `Community 54`, `Community 55`, `Community 57`, `Community 58`, `Community 61`, `Community 62`, `Community 63`, `Community 64`, `Community 65`, `Community 75`, `Community 77`, `Community 78`?**
  _High betweenness centrality (0.130) - this node is a cross-community bridge._
- **Why does `lucide-react` connect `Community 15` to `Community 1`, `Community 2`, `Community 6`, `Community 7`, `Community 9`, `Community 10`, `Community 11`, `Community 16`, `Community 18`, `Community 19`, `Community 21`, `Community 22`, `Community 23`, `Community 24`, `Community 25`, `Community 27`, `Community 29`, `Community 35`, `Community 36`, `Community 39`, `Community 40`, `Community 41`, `Community 44`, `Community 46`, `Community 48`, `Community 49`, `Community 50`, `Community 52`, `Community 54`, `Community 55`, `Community 57`, `Community 58`, `Community 61`, `Community 62`, `Community 63`, `Community 75`?**
  _High betweenness centrality (0.081) - this node is a cross-community bridge._
- **What connects `TenantContext`, `TabType`, `BankingPayoutsTabProps` to the rest of the system?**
  _491 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Community 0` be split into smaller, more focused modules?**
  _Cohesion score 0.062003968253968256 - nodes in this community are weakly interconnected._
- **Should `Community 1` be split into smaller, more focused modules?**
  _Cohesion score 0.13333333333333333 - nodes in this community are weakly interconnected._
- **Should `Community 2` be split into smaller, more focused modules?**
  _Cohesion score 0.10987726475745178 - nodes in this community are weakly interconnected._