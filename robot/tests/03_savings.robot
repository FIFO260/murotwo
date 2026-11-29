*** Settings ***
Documentation       A savings goal with a target; deposits move its progress.
Test Tags           finance    savings
Resource            ../resources/finance.resource
Suite Setup         Run Keywords    Start Signed In    AND    I delete every savings goal named "RF Rezerva"
Suite Teardown      Run Keywords    I delete every savings goal named "RF Rezerva"    AND    Close Browser


*** Test Cases ***
A deposit moves a savings goal towards its target
    Given I create the savings goal "RF Rezerva" for "1000"
    And the savings goal "RF Rezerva" shows "0,00 € z 1 000,00 €"
    When I deposit "400" to "RF Rezerva"
    Then the savings goal "RF Rezerva" shows "400,00 € z 1 000,00 €"
