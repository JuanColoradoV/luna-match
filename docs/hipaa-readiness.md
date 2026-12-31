# HIPAA readiness

**This prototype is not HIPAA compliant and does not claim to be.** It uses fictional clinicians, does not ask for a name, contact details or an account, and must not receive real patient information. This page shows what would have to be true before it could. It is a product plan, not legal advice.

HHS does not recognise a certification that would settle the question ([HHS guidance](https://www.hhs.gov/hipaa/for-professionals/faq/237/can-business-associates-self-certify/index.html)). Compliance depends on the organisation, its contracts, its people and its records, as well as the software.

## Who is responsible

LunaJoy's privacy counsel should confirm its role. If it is a covered entity, any vendor that stores or processes patient data for it is a business associate and needs a signed agreement (BAA) **before** any data flows. HHS says this applies to cloud hosts even when they hold only encrypted data ([cloud guidance](https://www.hhs.gov/hipaa/for-professionals/special-topics/health-information-technology/cloud-computing/index.html)).

## What becomes protected information

| Data | In this demo | In a real service |
|---|---|---|
| State, insurance, language, gender preference, needs | Not linked to a person | Protected once linked to a patient |
| Match audit and check-in feedback | In memory, erased on restart | Protected, with a retention rule |
| Appointments | Fictional | Protected |
| Request logs from this app | Method, route and status | Same, plus who accessed what |

## Security Rule status

| Safeguard | Status | What is missing |
|---|---|---|
| Risk analysis, 164.308(a)(1) | Gap | A dated analysis of where patient data lives, the risks and the plan. This comes first |
| Named security official, training, sanctions, 164.308 | Gap | LunaJoy's policies and people |
| Incident response, backup and recovery, 164.308 | Gap | Tested procedures |
| Vendor agreements, 164.308(b) and 164.314 | Gap | No BAA with the current host, which is a free plan |
| Physical safeguards, 164.310 | Gap | Device and workstation rules, and the host's controls under a BAA |
| Access control, 164.312(a) | Gap | Single sign-on, roles and automatic logoff. `/ops` is open in this demo |
| Audit controls, 164.312(b) | Partial | Match decisions are logged and cannot be edited. Access to records is not logged |
| Integrity, 164.312(c) | Partial | Append-only audit. No tamper-evident storage |
| Authentication, 164.312(d) | Gap | Patients and staff have no accounts |
| Transmission security, 164.312(e) | Partial | HTTPS on the public site and strict transport security. Internal connections would need review |
| Documentation kept for six years, 164.316 | Gap | Policies and records |

The Privacy Rule, breach notification, state law and any substance use records need their own review.

## Already in place

- No name, email, phone, account, cookie or analytics.
- The app's request logs leave out IP addresses, record ids and answers. A test checks this.
- API responses are never cached, and the site cannot be framed or indexed.
- Patient-facing responses never include weights or clinician load. The ops view does, and it is open in this demo.
- The first screen asks people not to enter real health information.

## Order of work

1. **Decide who owns it.** Privacy, security and clinical owners, then the risk analysis.
2. **Move to a host that signs a BAA.** Render's free instances are not eligible for its [HIPAA workspaces](https://render.com/docs/hipaa-compliance). LunaJoy may already have an approved cloud, which would be the better choice.
3. **Close access.** Single sign-on with multi-factor, roles, and a log of who viewed what.
4. **Protect the data.** Managed database, encryption at rest, backups, retention and deletion rules.
5. **Test it.** Security review, penetration test, and a practice run of a data incident.
6. **Pilot** with a small group after written approval from the owners in step 1.

**Launch gate:** no real patient data until steps 1 to 5 are complete and approved.

## Rule changes to watch

HHS proposed a stricter Security Rule in January 2025, including mandatory multi-factor authentication and encryption. Reports in 2026 put the final version no earlier than mid 2027 ([summary](https://www.hklaw.com/en/insights/publications/2026/07/hipaa-security-rule-amendments-now-projected-for-july-2027)). The current rule still applies. The plan above includes both controls so a final rule would be a smaller step.
