*** Settings ***
Documentation       The protection behind the sign-in, from the outside: without a session nothing opens, and a
...                 session with only the password (no TOTP code yet, "aal1") gets no page and — checked directly
...                 against the data API, not just the screens — no data: every read comes back empty and writes are
...                 refused. The same reads with the full session (aal2) do return the user's rows.
Test Tags           security
Resource            ../resources/common.resource
Library             OperatingSystem
Suite Setup         Start The Suite
Suite Teardown      Close Browser


*** Variables ***
@{TABLES}           accounts    transactions    categories    budgets    tasks    projects    tags    habits
...                 goals    events    savings_goals    debts    contacts    assets    investment_plans
...                 user_settings    backgrounds    checkups    checkup_visits


*** Test Cases ***
Without a session, every page sends me to sign in
    [Template]    Opening ${path} without a session sends me to sign in
    /
    /financie
    /financie/transakcie
    /financie/investicie
    /ulohy
    /ciele
    /navyky
    /kalendar
    /zabezpecenie
    /nastavenia

Without a session, the data export gives nothing
    Given I have no session
    When I ask for the data export
    Then it contains no data

With only the password, no page opens
    Given I signed in with the password only
    When I open    /financie
    Then I am asked for the code from the authenticator app
    When I open    /nastavenia
    Then I am asked for the code from the authenticator app

With only the password, the data API returns nothing and accepts nothing
    Given I signed in with the password only
    When I query the data API with my session
    Then my session is "aal1"
    And every read comes back empty
    And the write was refused
    When I ask for the data export
    Then it contains no data

With the code as well, the same reads return my data
    [Documentation]    The control for the test above: the empty reads mean "refused", not "nothing there".
    Given I signed in with the password only
    And I enter a fresh code from the authenticator app
    And I am let in
    When I query the data API with my session
    Then my session is "aal2"
    And the read of "user_settings" returns my row


*** Keywords ***
Opening ${path} without a session sends me to sign in
    I have no session
    Go To    ${BASE_URL}${path}
    Wait For Condition    Url    ==    ${BASE_URL}/prihlasenie
    [Teardown]    Close Context

I have no session
    Open A Fresh Session

I signed in with the password only
    Open A Fresh Session
    I sign in with the e2e user's password
    Wait For Condition    Url    ==    ${BASE_URL}/prihlasenie/overenie

I am let in
    Wait For Condition    Url    ==    ${BASE_URL}/

I open
    [Arguments]    ${path}
    Go To    ${BASE_URL}${path}

I am asked for the code from the authenticator app
    Wait For Condition    Url    ==    ${BASE_URL}/prihlasenie/overenie

I ask for the data export
    ${response}=    Http    /nastavenia/export?format=json
    Set Test Variable    ${EXPORT}    ${response}

it contains no data
    ${body}=    Convert To String    ${EXPORT}[body]
    Should Not Contain    ${body}    "transactions"
    Should Not Contain    ${body}    "accounts"

I query the data API with my session
    ${source}=    Get File    ${CURDIR}/../resources/data_api.js
    # The Browser library takes a bare function: drop the file's header comment.
    ${script}=    Evaluate    "\\n".join(line for line in $source.splitlines() if not line.startswith("//"))
    ${arguments}=    Create Dictionary    url=%{NEXT_PUBLIC_SUPABASE_URL}    key=%{NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY}
    ...    tables=${TABLES}
    ${result}=    Evaluate JavaScript    ${None}    ${script}    arg=${arguments}
    Should Not Contain    ${result}    error
    Set Test Variable    ${API}    ${result}

my session is "${aal}"
    Should Be Equal    ${API}[aal]    ${aal}

every read comes back empty
    FOR    ${table}    IN    @{TABLES}
        Should Be Equal As Integers    ${API}[reads][${table}]    0    msg=${table}: rows visible to a password-only session
    END

the write was refused
    Should Not Be Equal As Integers    ${API}[writeStatus]    201
    Should Be True    ${API}[writeStatus] >= 400    msg=insert answered ${API}[writeStatus]

the read of "${table}" returns my row
    Should Be True    ${API}[reads][${table}] >= 1    msg=${table}: ${API}[reads][${table}]
