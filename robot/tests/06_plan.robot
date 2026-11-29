*** Settings ***
Documentation       The monthly plan: what to put aside and where. A deposit prefilled with what's missing ticks it off.
Test Tags           finance    plan
Resource            ../resources/finance.resource
Suite Setup         Run Keywords    Start Signed In    AND    I delete every savings goal named "RF Plán"
Suite Teardown      Run Keywords    I delete every savings goal named "RF Plán"    AND    Close Browser


*** Test Cases ***
Paying what the plan asks for ticks the month off
    Given I create the savings goal "RF Plán" for "5000"
    And I plan "100" a month, all of it to the savings goal "RF Plán"
    And the plan says "RF Plán" is missing "100,00 €"
    When I pay the planned amount into "RF Plán"
    Then the plan for this month is complete
