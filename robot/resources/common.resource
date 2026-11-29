*** Settings ***
Documentation       Shared setup for every suite: the safety guards, the browser, and signing in as the dedicated
...                 e2e user (password + TOTP). Secrets come from kod/.env.local and are never written to the log.
Library             Browser    timeout=20s    run_on_failure=Take Screenshot \ EMBED
Library             ../libraries/guards.py
Library             ../libraries/totp.py


*** Variables ***
${BASE_URL}         http://localhost:3000
${HEADLESS}         ${True}
# A desktop window: the + in the header and the hover actions are desktop UI; phones are covered by Playwright.
&{VIEWPORT}         width=1280    height=800


*** Keywords ***
Start The Suite
    [Documentation]    Refuses an unsafe run before anything opens, then starts one browser for the suite.
    Check The Run Is Safe    ${BASE_URL}
    New Browser    chromium    headless=${HEADLESS}

Open A Fresh Session
    [Documentation]    A new context: no cookies, no session — like a first visit on a new device.
    New Context    viewport=${VIEWPORT}    locale=sk-SK    timezoneId=Europe/Bratislava
    New Page    ${BASE_URL}/prihlasenie
    # The form submits through React: typing before hydration would be lost.
    Wait For Function    () => { const b = document.querySelector("button[type=submit]"); return !!b && Object.keys(b).some((k) => k.startsWith("__reactProps")); }

Start Signed In
    [Documentation]    Suite setup for everything behind the sign-in: guards, browser, a full (aal2) session.
    Start The Suite
    Open A Fresh Session
    I sign in with the e2e user's password
    I enter a fresh code from the authenticator app
    Wait For Condition    Url    ==    ${BASE_URL}/

I sign in with the e2e user's password
    # Fill Secret reads the environment variable itself, so neither the address nor the password reaches the log.
    Fill Secret    id=email    %E2E_EMAIL
    Fill Secret    id=password    %E2E_PASSWORD
    Click    role=button[name="Prihlásiť sa"]

I enter a fresh code from the authenticator app
    ${previous}=    Set Log Level    NONE
    ${code}=    Fresh Totp Code
    Fill Secret    id=totp-code    $code
    Set Log Level    ${previous}
    Click    role=button[name="Overiť"]

I am on
    [Arguments]    ${path}
    Go To    ${BASE_URL}${path}
    Wait Until The Page Has Loaded

Wait Until The Page Has Loaded
    [Documentation]    Streamed sections first (no skeleton left), then React's hydration (a click before it is lost).
    Wait For Function    () => !document.querySelector("main [data-skeleton]")
    # Every control, not just the header: streamed sections hydrate after the shell.
    Wait For Function    () => { const hydrated = (e) => Object.keys(e).some((k) => k.startsWith("__reactProps")); const header = document.querySelector("header button"); return !!header && hydrated(header) && [...document.querySelectorAll("main button, main [role=radio], main [role=switch], main input")].every(hydrated); }

I click and wait for the save
    [Documentation]    Clicks a control that saves through a Server Action and waits for the server's answer — the
    ...                screen updates optimistically, so moving on at once would race the save.
    [Arguments]    ${selector}
    ${saved}=    Promise To    Wait For Response
    ...    matcher=(response) => response.request().method() === "POST" && !!response.request().headers()["next-action"]
    Click    ${selector}
    Wait For    ${saved}

Expand "${label}" if it is collapsed
    [Documentation]    The "Dosiahnuté", "Vyrovnané", "Predané"… sections start collapsed.
    ${toggle}=    Set Variable    role=button[name=/^${label}/]
    ${count}=    Get Element Count    ${toggle}
    IF    ${count} > 0
        ${expanded}=    Get Attribute    ${toggle}    aria-expanded
        IF    "${expanded}" == "false"    Click    ${toggle}
    END
