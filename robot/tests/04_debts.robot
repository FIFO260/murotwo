*** Settings ***
Documentation       A debt I owe a person, and a repayment that lowers what's left.
Test Tags           finance    debts
Resource            ../resources/finance.resource
Suite Setup         Run Keywords    Start Signed In    AND    I delete every debt to "RF Peter"
Suite Teardown      Run Keywords    I delete every debt to "RF Peter"    AND    Close Browser


*** Test Cases ***
A repayment lowers what I still owe
    Given I record that I owe "RF Peter" "80"
    And the debt to "RF Peter" shows "80,00 €"
    When I repay "30" to "RF Peter"
    Then the debt to "RF Peter" shows "50,00 € z 80,00 €"
