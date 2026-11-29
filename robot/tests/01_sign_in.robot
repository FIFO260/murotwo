*** Settings ***
Documentation       Signing in takes two steps: the password, then a 6-digit code from an authenticator app (TOTP).
...                 Only both together open the dashboard; signing out ends the session on this device.
Test Tags           auth    security
Resource            ../resources/common.resource
Suite Setup         Start The Suite
Test Setup          Open A Fresh Session
Test Teardown       Close Context


*** Test Cases ***
The password alone stops at the code step
    Given I am on the sign-in page
    When I sign in with the e2e user's password
    Then I am asked for the code from the authenticator app

A wrong code is refused with a message that gives nothing away
    Given I signed in with the password and was asked for the code
    When I enter the code "000000"
    Then I see the message "Kód nesedí alebo vypršal."
    And I am still asked for the code

The right code opens the dashboard, and signing out ends the session
    Given I signed in with the password and was asked for the code
    When I enter a fresh code from the authenticator app
    Then I see the dashboard
    When I sign out
    Then I am back on the sign-in page
    And the dashboard sends me back to sign in


*** Keywords ***
I am on the sign-in page
    Get Url    ==    ${BASE_URL}/prihlasenie
    Get Element States    role=button[name="Prihlásiť sa"]    contains    visible

I am asked for the code from the authenticator app
    Wait For Condition    Url    ==    ${BASE_URL}/prihlasenie/overenie
    Get Element States    role=heading[name="Overenie"]    contains    visible

I signed in with the password and was asked for the code
    I sign in with the e2e user's password
    I am asked for the code from the authenticator app

I enter the code "${code}"
    Fill Text    id=totp-code    ${code}
    Click    role=button[name="Overiť"]

I see the message "${message}"
    Get Text    id=totp-code-error    ==    ${message}

I am still asked for the code
    I am asked for the code from the authenticator app

I see the dashboard
    Wait For Condition    Url    ==    ${BASE_URL}/
    Get Element States    role=heading[name="Dnešné úlohy"]    contains    visible

I sign out
    Wait Until The Page Has Loaded
    Click    role=button[name="Odhlásiť sa"]

I am back on the sign-in page
    Wait For Condition    Url    ==    ${BASE_URL}/prihlasenie

the dashboard sends me back to sign in
    Go To    ${BASE_URL}/
    Wait For Condition    Url    ==    ${BASE_URL}/prihlasenie
