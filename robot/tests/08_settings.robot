*** Settings ***
Documentation       Nastavenia: the colours, single-key calendar shortcuts and the places for the weather card.
...                 Everything changed here is put back in the teardown.
Test Tags           settings
Resource            ../resources/settings.resource
Suite Setup         Run Keywords    Start Signed In    AND    I delete every weather place starting with "RF "
Suite Teardown      Run Keywords    Put The Settings Back    AND    Close Browser


*** Test Cases ***
New colours apply at once and stay after a reload
    When I choose the colours "Amber"
    Then the app is painted in "amber"
    And the colours survive a reload    amber
    When I choose the colours "Ink Violet"
    Then the app is painted in "ink-violet"

Single-key calendar shortcuts can be turned off
    Given I turn the single-key shortcuts off
    When I press "n" on the calendar
    Then a new event form does not open
    Given I turn the single-key shortcuts on
    When I press "n" on the calendar
    Then a new event form opens

A weather place is added by its coordinates and removed again
    When I add the weather place "RF Chata" at "49,0811", "19,6118"
    Then the weather places include "RF Chata" at "49,0811, 19,6118"
    When I delete every weather place starting with "RF "
    Then the weather places don't include "RF Chata"


*** Keywords ***
Put The Settings Back
    I choose the colours "Ink Violet"
    I turn the single-key shortcuts on
    I delete every weather place starting with "RF "
