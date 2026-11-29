*** Settings ***
Documentation       Keywords for preventive check-ups (F8): the "Prehliadky" view of /kalendar and their
...                 appointments in the agenda.
Resource            common.resource
Library             DateTime


*** Variables ***
${CHECKUPS}         /kalendar?pohlad=prehliadky


*** Keywords ***
the check-up "${name}" every ${months} months, last visited ${days} days ago
    ${last}=    Day From Today    -${days}
    I am on    ${CHECKUPS}
    Click    role=main >> role=button[name="Nová prehliadka"] >> nth=0
    Fill Text    role=dialog >> role=textbox[name="Názov"]    ${name}
    Fill Text    role=dialog >> role=spinbutton[name="Raz za (mesiacov)"]    ${months}
    Fill Text    id=checkup-last-visit    ${last}
    Click    role=dialog >> role=button[name="Pridať"]
    Wait For Elements State    role=dialog    detached

the check-up "${name}" shows "${text}"
    [Documentation]    Retried: the list re-renders a moment after a save.
    Wait For Elements State    ${{'css=li[data-checkup="${name}"]'}} >> text="${text}"    visible    timeout=10s

I book "${name}" for today at the start of the day
    [Documentation]    "Objednať" opens the event form prefilled for this check-up. 00:00–00:05 today: already
    ...                begun, so "Bol som" is offered, and still today, so the check-up counts as booked.
    ${today}=    Day From Today    0
    I am on    ${CHECKUPS}
    Click    css=li[data-checkup="${name}"] >> role=button[name="Objednať"]
    Fill Text    id=event-start-date    ${today}
    Fill Text    id=event-end-date    ${today}
    Fill Text    id=event-start-time    00:00
    Fill Text    id=event-end-time    00:05
    Click    role=dialog >> role=button[name="Vytvoriť"]
    Wait For Elements State    role=dialog    detached

the appointment "${name}" is in today's agenda with the check-up icon
    ${today}=    Day From Today    0
    I am on    /kalendar?pohlad=agenda&datum=${today}
    Wait For Elements State    role=button[name=/^${name},/] >> role=img[name="Prehliadka"]    visible

I mark "${name}" as visited from its appointment
    ${today}=    Day From Today    0
    I am on    /kalendar?pohlad=agenda&datum=${today}
    Click    role=button[name=/^${name},/]
    I click and wait for the save    role=button[name="Bol som"]
    I am on    ${CHECKUPS}

the last visit of "${name}" is today
    ${today}=    Day From Today    0
    ${shown}=    Slovak Date    ${today}
    I am on    ${CHECKUPS}
    Wait For Elements State    css=li[data-checkup="${name}"] >> text="${shown}"    visible    timeout=10s

I delete every check-up named "${name}"
    [Documentation]    The check-up goes with its visits; its appointments stay as ordinary events — those go too.
    I am on    ${CHECKUPS}
    WHILE    True    limit=10
        ${count}=    Get Element Count    css=li[data-checkup="${name}"]
        IF    ${count} == 0    BREAK
        Click    css=li[data-checkup="${name}"] >> nth=0 >> role=button[name="Ďalšie možnosti — ${name}"]
        Click    role=button[name="Zmazať prehliadku"]
        Click    role=button[name="Naozaj zmazať aj s návštevami?"]
        Wait For Condition    Element Count    css=li[data-checkup="${name}"]    ==    ${count - 1}
    END
    ${today}=    Day From Today    0
    I am on    /kalendar?pohlad=agenda&datum=${today}
    WHILE    True    limit=10
        ${count}=    Get Element Count    role=button[name=/^${name},/]
        IF    ${count} == 0    BREAK
        Click    role=button[name=/^${name},/] >> nth=0
        Click    role=button[name="Zmazať"]
        Click    role=button[name=/^Naozaj zmazať/]
        Wait For Condition    Element Count    role=button[name=/^${name},/]    ==    ${count - 1}
    END

Day From Today
    [Documentation]    A date in Europe/Bratislava as YYYY-MM-DD, ${offset} days from today.
    [Arguments]    ${offset}
    ${today}=    Evaluate    datetime.datetime.now(zoneinfo.ZoneInfo("Europe/Bratislava")).date()    modules=datetime,zoneinfo
    ${day}=    Evaluate    ($today + datetime.timedelta(days=int($offset))).isoformat()    modules=datetime
    RETURN    ${day}

Slovak Date
    [Documentation]    "2026-11-29" → "29. 11. 2026", as the app prints plain dates.
    [Arguments]    ${iso}
    ${parts}=    Evaluate    [int(p) for p in $iso.split("-")]
    RETURN    ${parts}[2]. ${parts}[1]. ${parts}[0]
