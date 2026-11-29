*** Settings ***
Documentation       A task created with the "+" in the header — on Úlohy it makes a task, not a transaction — and
...                 completed from the list.
Test Tags           tasks
Resource            ../resources/tasks.resource
Suite Setup         Run Keywords    Start Signed In    AND    I delete every task starting with "RF "
Suite Teardown      Run Keywords    I delete every task starting with "RF "    AND    Close Browser


*** Test Cases ***
The + on Úlohy creates a task that can be completed
    Given I open the task list
    When I use the + in the header
    And I name the task "RF Kúpiť mlieko" and create it
    Then the task "RF Kúpiť mlieko" is on the list
    When I complete the task "RF Kúpiť mlieko"
    Then the task "RF Kúpiť mlieko" is done
