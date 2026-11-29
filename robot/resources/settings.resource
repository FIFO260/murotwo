*** Settings ***
Documentation       Keywords for /nastavenia: colours, single-key calendar shortcuts, weather places.
Resource            common.resource


*** Variables ***
${WEATHER}          id=pocasie
${SHORTCUTS}        role=switch[name="Jednoklávesové skratky"]


*** Keywords ***
I choose the colours "${theme}"
    I am on    /nastavenia
    I click and wait for the save    role=radiogroup[name="Farby"] >> role=radio[name="${theme}" s]

The app is painted in "${theme_id}"
    Wait Until Keyword Succeeds    10s    250ms    Get Attribute    html    data-theme    ==    ${theme_id}

The colours survive a reload
    [Arguments]    ${theme_id}
    Reload
    Wait Until The Page Has Loaded
    The app is painted in "${theme_id}"

I turn the single-key shortcuts ${state}
    I am on    /nastavenia
    ${want}=    Set Variable If    "${state}" == "on"    true    false
    ${now}=    Get Attribute    ${SHORTCUTS}    aria-checked
    IF    "${now}" != "${want}"    I click and wait for the save    ${SHORTCUTS}
    Get Attribute    ${SHORTCUTS}    aria-checked    ==    ${want}

I press "${key}" on the calendar
    I am on    /kalendar
    # Single-key shortcuts ignore keys typed into a field: make sure nothing has the focus.
    Evaluate JavaScript    ${None}    () => document.activeElement?.blur()
    Keyboard Key    press    ${key}

A new event form ${state}
    IF    "${state}" == "opens"
        Wait For Elements State    role=dialog[name="Nová udalosť"]    visible
        Keyboard Key    press    Escape
    ELSE
        # Nothing to wait for when nothing should happen — give a listener time to react.
        Sleep    500ms
        Get Element Count    role=dialog[name="Nová udalosť"]    ==    0
    END

I add the weather place "${name}" at "${latitude}", "${longitude}"
    I am on    /nastavenia
    Click    ${WEATHER} >> role=button[name="Pridať lokalitu"]
    Click    ${WEATHER} >> role=button[name="Zadať súradnice ručne"]
    Fill Text    ${WEATHER} >> role=textbox[name="Názov" s]    ${name}
    Fill Text    ${WEATHER} >> role=textbox[name="Šírka"]    ${latitude}
    Fill Text    ${WEATHER} >> role=textbox[name="Dĺžka"]    ${longitude}
    I click and wait for the save    ${WEATHER} >> role=button[name="Pridať" s]

The weather places include "${name}" at "${coordinates}"
    Wait For Elements State    ${WEATHER} >> css=li:has-text("${name}")    visible
    Get Text    ${WEATHER} >> css=li:has-text("${name}")    contains    ${coordinates}

I delete every weather place starting with "${prefix}"
    I am on    /nastavenia
    WHILE    True    limit=10
        ${count}=    Get Element Count    ${WEATHER} >> css=li:has-text("${prefix}")
        IF    ${count} == 0    BREAK
        ${row}=    Set Variable    ${WEATHER} >> css=li:has-text("${prefix}") >> nth=0
        Click    ${row} >> role=button[name="Zmazať" s]
        I click and wait for the save    ${row} >> role=button[name="Naozaj zmazať"]
        Wait For Condition    Element Count    ${WEATHER} >> css=li:has-text("${prefix}")    ==    ${count - 1}
    END

The weather places don't include "${name}"
    Wait For Condition    Element Count    ${WEATHER} >> css=li:has-text("${name}")    ==    0
