*** Settings ***
Documentation       How the quick entry reads a typed amount — one row per input. A decimal comma or dot, spaces
...                 as thousands separators, at most two decimals; "+" or "-" pick income or expense. Anything else,
...                 or zero, is refused with a hint instead of being saved. Each saved amount is undone right away.
Test Tags           finance    quick-entry    data-driven
Resource            ../resources/finance.resource
Suite Setup         Start Signed In With An Account
Suite Teardown      Run Keywords    Remove Everything The Suite Created    AND    Close Browser
Test Setup          Open The Quick Entry On Transakcie
Test Template       Typing the amount gives


*** Test Cases ***                          AMOUNT          RESULT
Decimal comma                               12,50           -12,50 €
Decimal dot                                 12.50           -12,50 €
Thousands with a space, one decimal         1 234,5         -1 234,50 €
Below one euro                              0,1             -0,10 €
Minus means an expense                      -5              -5,00 €
Plus means income                           +5              +5,00 €
Three decimals                              1,234           Zadaj sumu, napríklad 12,50.
Letters                                     abc             Zadaj sumu, napríklad 12,50.
Nothing typed                               ${EMPTY}        Zadaj sumu, napríklad 12,50.
Zero                                        0               Zadaj sumu, napríklad 12,50.


*** Keywords ***
Open The Quick Entry On Transakcie
    I am on    /financie/transakcie
    I open the quick entry with the keyboard shortcut

Typing the amount gives
    [Arguments]    ${amount}    ${result}
    Given I type the amount "${amount}"
    And I say where: "RF Suma"
    And I pay from the account "${ACCOUNT}"
    When I save the entry
    IF    "€" in $result
        Then the quick entry shows "RF Suma" saved as "${result}"
        And I undo "RF Suma" saved as "${result}"
    ELSE
        Then the quick entry refuses it with "${result}"
    END

the quick entry refuses it with "${message}"
    Get Text    ${QUICK_ENTRY} >> role=alert    ==    ${message}
    Get Element States    ${QUICK_ENTRY} >> role=button[name=/^Späť:/]    *=    detached
