*** Settings ***
Documentation       The evening entry: Ctrl/Cmd+Shift+E opens a form with the amount already focused; one save
...                 and the expense is in Transakcie. Deleting it from its sheet takes two clicks.
Test Tags           finance    quick-entry
Resource            ../resources/finance.resource
Suite Setup         Start Signed In With An Account
Suite Teardown      Run Keywords    Remove Everything The Suite Created    AND    Close Browser


*** Test Cases ***
An expense from the quick entry appears in Transakcie
    Given I am on    /financie/transakcie
    When I open the quick entry with the keyboard shortcut
    And I type the amount "12,50"
    And I say where: "RF Kaviareň"
    And I pay from the account "${ACCOUNT}"
    And I save the entry
    Then the quick entry shows "RF Kaviareň" saved as "-12,50 €"
    When I close the quick entry
    Then Transakcie lists "RF Kaviareň" with "-12,50 €"

A transaction is deleted from its own sheet, in two deliberate clicks
    Given Transakcie lists "RF Kaviareň" with "-12,50 €"
    When I delete the transaction "RF Kaviareň" from its sheet
    Then Transakcie no longer lists "RF Kaviareň"
