*** Settings ***
Documentation       Keywords for tasks on /ulohy.
Resource            common.resource


*** Keywords ***
I open the task list
    I am on    /ulohy
    Click    role=tab[name="Zoznam"]

I use the + in the header
    [Documentation]    The header's "+" follows the page: on Úlohy it creates a task (on a phone the floating + does).
    Click    role=banner >> role=button[name="Nová úloha"]

I name the task "${title}" and create it
    Fill Text    id=task-title    ${title}
    Click    role=button[name="Vytvoriť úlohu"]
    Wait For Elements State    role=dialog    detached

The task "${title}" is on the list
    Wait For Elements State    css=li:has-text("${title}")    visible

I complete the task "${title}"
    I click and wait for the save    css=[aria-label="Dokončiť úlohu: ${title}"]

The task "${title}" is done
    [Documentation]    The "Hotové" group appears (collapsed) once the first task is finished — retry until it's there.
    Wait Until Keyword Succeeds    10s    300ms    Finished Task "${title}" Is Shown

Finished Task "${title}" Is Shown
    Open The Finished Tasks
    Wait For Elements State    css=[aria-label="Znova otvoriť úlohu: ${title}"]    visible    timeout=1s

Open The Finished Tasks
    ${closed}=    Get Element Count    css=details:not([open]) >> text=/^Hotové/
    IF    ${closed} > 0    Click    css=details:not([open]) > summary

I delete every task starting with "${prefix}"
    I open the task list
    Open The Finished Tasks
    WHILE    True    limit=20
        ${count}=    Get Element Count    css=li:has-text("${prefix}")
        IF    ${count} == 0    BREAK
        Click    css=li:has-text("${prefix}") >> nth=0 >> text=/^${prefix}/
        # Delete is armed by the first click and confirmed by the second.
        Click    role=dialog >> role=button[name="Zmazať"]
        Click    role=dialog >> role=button[name=/^(Zmazať|Naozaj zmazať\\?)$/]
        Wait For Condition    Element Count    css=li:has-text("${prefix}")    ==    ${count - 1}
        Open The Finished Tasks
    END
