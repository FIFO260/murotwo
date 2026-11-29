*** Settings ***
Documentation       A holding I already have, valued at a price entered by hand.
Test Tags           finance    investments
Resource            ../resources/finance.resource
Suite Setup         Run Keywords    Start Signed In    AND    Clean Up Investments
...                 AND    I create the account "RF Broker" of type "Investičný účet"
Suite Teardown      Run Keywords    Clean Up Investments    AND    Close Browser


*** Test Cases ***
A holding is valued at the price I enter
    Given I add the holding "RFETF" of "10" pieces at "100" held at "RF Broker"
    And the position "RFETF" shows "10 ks"
    And the position "RFETF" shows "1 000,00 €"
    When I set the price of "RFETF" to "120" by hand
    Then the position "RFETF" shows "1 200,00 €"
    And the position "RFETF" shows "+200,00 €"


*** Keywords ***
Clean Up Investments
    I delete every holding "RFETF"
    I delete every account named "RF Broker"
