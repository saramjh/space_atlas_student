"""Release guard: never re-open owner-completed Space Atlas GSC/GA4 tasks.

These are historical, owner-authenticated completion records, not proof of
parental consent for individual learners or permission for Cloudflare writes.
"""
from pathlib import Path
import json

ROOT=Path(__file__).resolve().parents[1]
COMPLETED=ROOT/'data/completed-google-controls.json'


def validate_status(status:dict)->None:
    assert status.get('schemaVersion')==1
    assert status.get('scope')=='spaceatlasedu.org'
    assert status.get('authoritativeOwnerCorrectionDate')=='2026-12-05'
    controls=status['controls']
    assert set(controls)=={'gsc_child_directed_site_designation','ga4_google_signals'}
    gsc=controls['gsc_child_directed_site_designation']
    ga4=controls['ga4_google_signals']
    assert gsc['status']=='completed' and gsc['completedOn']=='2026-11-03'
    assert ga4['status']=='disabled'
    assert gsc['verifiedPreviously'] is True and ga4['verifiedPreviously'] is True
    assert gsc['requiresOwnerReconfiguration'] is False
    assert ga4['requiresOwnerReconfiguration'] is False
    assert '2026-11-02' in gsc['evidence'] and '2026-11-03' in gsc['evidence']
    assert status['separateQuizService']['provider']=='Cloudflare Workers/D1'
    separate=status['separateQuizService']
    assert separate['collectionStatus'] in ('disabled','enabled')
    # A later scoped Cloudflare launch may update its own status without
    # re-opening the completed GSC or GA4 tasks.
    if separate['collectionStatus']=='enabled':
        assert separate.get('approvedLaunchReceipt'), 'Separate quiz launch receipt required'
    assert separate['notBlockedByIncompleteGscDesignation'] is True
    assert status['separateQuizService']['requiresSeparatePublicCollectionDecision'] is True
    caveats=status['caveats']
    assert caveats['siteTagIsIndividualParentalConsent'] is False
    assert caveats['missingPerRequestTFATProvesGscIncomplete'] is False
    assert caveats['missingInPageConsentModeProvesAccountConsentIncomplete'] is False
    assert status['documentation']['searchConsole'].startswith('https://support.google.com/webmasters/')
    assert status['documentation']['adsense'].startswith('https://support.google.com/adsense/')


def validate_repo()->None:
    validate_status(json.loads(COMPLETED.read_text()))
    agent=(ROOT/'AGENTS.md').read_text()
    assert 'COMPLETED' in agent and '2–3 November 2026' in agent
    assert 'GA4 Google Signals: DISABLED' in agent
    assert 'Do not' in agent and 'data/completed-google-controls.json' in agent
    assert 'do not silently enable' in agent.lower()
    readme=(ROOT/'README.md').read_text()
    assert 'Already completed Google controls' in readme and 'Google Signals' in readme
    gate=(ROOT/'docs/QUIZ_CHILD_PRIVACY_LAUNCH_GATE_20261205.md').read_text()
    assert 'GSC child-directed treatment — COMPLETED' in gate
    assert 'GA4 Google Signals — COMPLETED' in gate
    assert 'CLOSED / DO NOT RE-REQUEST' in gate
    assert 'new quiz analytics data flows' in gate
    ipgate=(ROOT/'docs/QUIZ_IP_NETWORK_GUARD_20261205.md').read_text()
    assert 'do not re-open the completed' in ipgate
    assert 'ten-answer batch' in ipgate
    assert 'resolve existing child-directed GA4/AdSense/consent' not in ipgate
    oldaudit=(ROOT/'docs/ADSENSE_AND_SUPERVISED_CLASSROOM_FINAL_AUDIT_20261029.md').read_text()
    assert 'Historical note, superseded' in oldaudit
    assert '2–3 November 2026' in oldaudit
    notice=(ROOT/'pages/privacy/content.html').read_text()
    assert 'Google Search Console child-directed designation was completed in November 2026' in notice
    assert 'site-wide child-directed designation is already in place' in notice
    assert 'every visitor has given individual consent' in notice
    assert 'separate quiz-analytics provider' in notice
    assert 'Direct unsupervised student use is not being recommended while child-directed advertising' not in notice
    build=(ROOT/'build.py').read_text()
    assert "Google's site-wide child-directed treatment has been configured" in build
    assert 'GA4 Google Signals are disabled' in build
    assert 'age-related data handling is under review' not in build
    # The quiz deployment is verified independently by
    # ci/verify_quiz_insights.py; this Google guard must not permanently block
    # a separately approved future quiz analytics launch.
    assert 'CONSENT_GRANTED' not in notice and 'parental consent obtained' not in notice.lower()


if __name__=='__main__':
    validate_repo()
    print('COMPLETED_GOOGLE_CONTROLS_LOCKED: GSC child-directed completed, GA4 Signals disabled; Cloudflare quiz collection independently off')
