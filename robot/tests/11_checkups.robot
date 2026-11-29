*** Settings ***
Documentation       A preventive check-up (F8): overdue → booked as a one-off appointment in the "Zdravie" layer →
...                 "Bol som" on the appointment restarts the interval. Only the type and dates are stored.
Test Tags           calendar    checkups
Resource            ../resources/checkups.resource
Suite Setup         Run Keywords    Start Signed In    AND    I delete every check-up named "RF Zubár"
Suite Teardown      Run Keywords    I delete every check-up named "RF Zubár"    AND    Close Browser


*** Test Cases ***
An overdue check-up is booked, visited, and its interval restarts
    Given the check-up "RF Zubár" every 6 months, last visited 213 days ago
    Then the check-up "RF Zubár" shows "Po termíne"
    When I book "RF Zubár" for today at the start of the day
    Then the check-up "RF Zubár" shows "Objednané"
    And the appointment "RF Zubár" is in today's agenda with the check-up icon
    When I mark "RF Zubár" as visited from its appointment
    Then the check-up "RF Zubár" shows "V poriadku"
    And the last visit of "RF Zubár" is today
