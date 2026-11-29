*** Settings ***
Documentation       Keywords for money: accounts, the quick entry (Ctrl/Cmd+Shift+E) and the transaction list.
...                 Everything the suite creates is prefixed "RF " and removed again.
Resource            common.resource
Library             ../libraries/money.py


*** Variables ***
${ACCOUNT}          RF Účet
${QUICK_ENTRY}      role=dialog[name="Nová transakcia"]


*** Keywords ***
Start Signed In With An Account
    Start Signed In
    Remove Everything The Suite Created
    I create the account "${ACCOUNT}"

Remove Everything The Suite Created
    [Documentation]    Idempotent: also cleans up after an earlier run that was cut short.
    I am on    /financie/transakcie
    WHILE    True    limit=50
        ${rows}=    Get Element Count    css=li:has-text("RF ")
        IF    ${rows} == 0    BREAK
        I delete the transaction "RF " from its sheet
    END
    I am on    /financie/ucty
    WHILE    True    limit=10
        ${rows}=    Get Element Count    css=li:has-text("${ACCOUNT}")
        IF    ${rows} == 0    BREAK
        Click    css=li:has-text("${ACCOUNT}") >> role=button[name="Zmazať účet"]
        Wait For Condition    Element Count    css=li:has-text("${ACCOUNT}")    ==    ${rows - 1}
    END

I create the account "${name}"
    I am on    /financie/ucty
    Click    role=button[name="Nový účet"]
    Fill Text    role=dialog >> role=textbox[name="Názov"]    ${name}
    Fill Text    role=dialog >> role=textbox[name="Počiatočný zostatok"]    0
    Click    role=button[name="Vytvoriť účet"]
    Wait For Elements State    css=li:has-text("${name}")    visible

I open the quick entry with the keyboard shortcut
    [Documentation]    The shortcut listener exists only after hydration — retry the chord until the form is up.
    Wait Until Keyword Succeeds    10x    500ms    Press The Quick Entry Shortcut

Press The Quick Entry Shortcut
    Keyboard Key    down    Control
    Keyboard Key    down    Shift
    Keyboard Key    press    KeyE
    Keyboard Key    up    Shift
    Keyboard Key    up    Control
    Wait For Elements State    ${QUICK_ENTRY}    visible    timeout=1s

I type the amount "${amount}"
    Fill Text    ${QUICK_ENTRY} >> role=textbox[name="Suma"]    ${amount}

I say where: "${place}"
    Fill Text    ${QUICK_ENTRY} >> role=combobox[name="Kde / za čo"]    ${place}

I pay from the account "${account}"
    Click    ${QUICK_ENTRY} >> role=combobox[name="Účet"]
    Click    role=option[name="${account}"]

I save the entry
    Click    ${QUICK_ENTRY} >> role=button[name="Uložiť"]

The quick entry shows "${place}" saved as "${amount}"
    [Documentation]    Each saved entry gets an undo button named "Späť: <place> <amount>".
    ${pattern}=    Accessible Name Pattern    Späť: ${place}    ${amount}
    Wait For Elements State    ${QUICK_ENTRY} >> role=button[name=${pattern}]    visible

I undo "${place}" saved as "${amount}"
    ${pattern}=    Accessible Name Pattern    Späť: ${place}    ${amount}
    Click    ${QUICK_ENTRY} >> role=button[name=${pattern}]
    Wait For Elements State    ${QUICK_ENTRY} >> role=button[name=${pattern}]    detached

I close the quick entry
    Click    ${QUICK_ENTRY} >> role=button[name="Hotovo"]
    Wait For Elements State    ${QUICK_ENTRY}    detached

Transakcie lists "${place}" with "${amount}"
    I am on    /financie/transakcie
    ${row}=    Set Variable    css=li:has-text("${place}")
    Wait For Elements State    ${row}    visible
    ${text}=    Get Text    ${row}
    Should Match Money    ${text}    ${amount}

I delete the transaction "${place}" from its sheet
    [Documentation]    The row opens its edit sheet; delete takes two clicks there (the first one only arms it).
    ${rows}=    Get Element Count    css=li:has-text("${place}")
    Click    css=li:has-text("${place}") >> nth=0 >> role=button >> nth=0
    ${sheet}=    Set Variable    role=dialog[name="Upraviť transakciu"]
    Click    ${sheet} >> role=button[name="Zmazať"]
    Click    ${sheet} >> role=button[name="Naozaj zmazať?"]
    Wait For Condition    Element Count    css=li:has-text("${place}")    ==    ${rows - 1}

Transakcie no longer lists "${place}"
    Wait For Condition    Element Count    css=li:has-text("${place}")    ==    0

Text Of "${selector}" Shows "${expected}"
    [Documentation]    Retried by the "… shows …" keywords: lists update a moment after a save.
    ${text}=    Get Text    ${selector}
    Should Match Money    ${text}    ${expected}

# --- Accounts of a chosen type ---------------------------------------------------------------------------------

I create the account "${name}" of type "${type}"
    I am on    /financie/ucty
    Click    role=button[name="Nový účet"]
    Fill Text    role=dialog >> role=textbox[name="Názov"]    ${name}
    Click    role=dialog >> role=combobox[name="Typ účtu"]
    Click    role=option[name="${type}"]
    Fill Text    role=dialog >> role=textbox[name="Počiatočný zostatok"]    0
    Click    role=button[name="Vytvoriť účet"]
    Wait For Elements State    css=li:has-text("${name}")    visible

I delete every account named "${name}"
    I am on    /financie/ucty
    WHILE    True    limit=10
        ${rows}=    Get Element Count    css=li:has-text("${name}")
        IF    ${rows} == 0    BREAK
        Click    css=li:has-text("${name}") >> nth=0 >> role=button[name="Zmazať účet"]
        Wait For Condition    Element Count    css=li:has-text("${name}")    ==    ${rows - 1}
    END

# --- Savings ---------------------------------------------------------------------------------------------------

The savings goal "${goal}"
    [Documentation]    The goal's card on /financie/sporenie.
    RETURN    css=li:has(button:text-is("${goal}"))

I create the savings goal "${goal}" for "${target}"
    I am on    /financie/sporenie
    Click    role=button[name="Nový cieľ" s]
    ${form}=    Set Variable    role=dialog[name="Nový sporiaci cieľ"]
    Fill Text    ${form} >> role=textbox[name="Názov" s]    ${goal}
    Fill Text    ${form} >> role=textbox[name="Cieľová suma"]    ${target}
    Click    ${form} >> role=button[name="Vytvoriť cieľ"]
    Wait For Elements State    role=dialog    detached

I deposit "${amount}" to "${goal}"
    ${card}=    The savings goal "${goal}"
    Click    ${card} >> role=button[name="Vklad — ${goal}"]
    ${form}=    Set Variable    role=dialog[name="Vklad — ${goal}"]
    Fill Text    ${form} >> role=textbox[name="Suma"]    ${amount}
    ${transfer}=    Get Element Count    ${form} >> role=checkbox[name=/Zapísať aj ako prevod/] >> visible=true
    IF    ${transfer} > 0
        ${checked}=    Get Checkbox State    ${form} >> role=checkbox[name=/Zapísať aj ako prevod/]
        IF    ${checked}    Click    ${form} >> role=checkbox[name=/Zapísať aj ako prevod/]
    END
    Click    ${form} >> role=button[name="Zapísať vklad"]
    Wait For Elements State    role=dialog    detached

The savings goal "${goal}" shows "${progress}"
    ${card}=    The savings goal "${goal}"
    Wait Until Keyword Succeeds    10s    250ms    Text Of "${card}" Shows "${progress}"

I delete every savings goal named "${goal}"
    I am on    /financie/sporenie
    Expand "Dosiahnuté" if it is collapsed
    WHILE    True    limit=10
        ${count}=    Get Element Count    css=button:text-is("${goal}")
        IF    ${count} == 0    BREAK
        Click    css=button:text-is("${goal}") >> nth=0
        Click    role=button[name="Zmazať cieľ"]
        Click    role=button[name="Naozaj? Prevody ostanú"]
        Wait For Elements State    role=dialog    detached
        Wait For Condition    Element Count    css=button:text-is("${goal}")    ==    ${count - 1}
    END

# --- Debts -----------------------------------------------------------------------------------------------------

I record that I owe "${person}" "${amount}"
    I am on    /financie/dlhy
    Click    role=button[name="Nový dlh"]
    ${form}=    Set Variable    role=dialog[name="Nový dlh"]
    Click    ${form} >> role=button[name="Dlžím"]
    Fill Text    ${form} >> role=textbox[name="Osoba"]    ${person}
    Fill Text    ${form} >> role=textbox[name="Suma"]    ${amount}
    Click    ${form} >> role=button[name="Zapísať dlh"]
    Wait For Elements State    role=dialog    detached

I repay "${amount}" to "${person}"
    Click    role=button[name=/^Splátka — ${person}/]
    ${form}=    Set Variable    role=dialog[name="Splátka — ${person}"]
    Fill Text    ${form} >> role=textbox[name="Suma"]    ${amount}
    Click    ${form} >> role=button[name="Zapísať splátku"]
    Wait For Elements State    role=dialog    detached

The debt to "${person}" shows "${progress}"
    Wait Until Keyword Succeeds    10s    250ms
    ...    Text Of "role=button[name=/^${person} ·/] >> nth=0 >> xpath=ancestor::li[1]" Shows "${progress}"

I delete every debt to "${person}"
    I am on    /financie/dlhy
    Expand "Vyrovnané" if it is collapsed
    WHILE    True    limit=10
        ${count}=    Get Element Count    role=button[name=/^${person} ·/]
        IF    ${count} == 0    BREAK
        Click    role=button[name=/^${person} ·/] >> nth=0
        Click    role=button[name="Zmazať dlh"]
        Click    role=button[name=/^Naozaj/]
        Wait For Elements State    role=dialog    detached
        Wait For Condition    Element Count    role=button[name=/^${person} ·/]    ==    ${count - 1}
    END
    Expand "Osoby bez dlhov" if it is collapsed
    WHILE    True    limit=10
        ${count}=    Get Element Count    css=li:has-text("${person}") >> role=button[name="Zmazať osobu"]
        IF    ${count} == 0    BREAK
        Click    css=li:has-text("${person}") >> nth=0 >> role=button[name="Zmazať osobu"]
        Click    css=li:has-text("${person}") >> nth=0 >> role=button[name="Naozaj zmazať?"]
        Wait For Condition    Element Count    css=li:has-text("${person}") >> role=button[name="Zmazať osobu"]
        ...    ==    ${count - 1}
    END

# --- Investments -----------------------------------------------------------------------------------------------

I add the holding "${symbol}" of "${pieces}" pieces at "${price}" held at "${broker}"
    I am on    /financie/investicie
    Click    role=button[name="Nové aktívum"]
    ${form}=    Set Variable    role=dialog[name="Nové aktívum"]
    Fill Text    ${form} >> role=textbox[name="Symbol" s]    ${symbol}
    Fill Text    ${form} >> role=textbox[name="Názov" s]    ${symbol} ETF
    Click    ${form} >> role=combobox[name="Broker (účet)"]
    Click    role=option[name="${broker}"]
    ${automatic}=    Get Checkbox State    ${form} >> role=checkbox[name=/Ceny automaticky/]
    IF    ${automatic}    Click    ${form} >> role=checkbox[name=/Ceny automaticky/]
    Fill Text    ${form} >> role=textbox[name="Kusy"]    ${pieces}
    Fill Text    ${form} >> role=textbox[name="Priemerná cena (EUR)"]    ${price}
    Click    ${form} >> role=button[name="Pridať aktívum"]
    Wait For Elements State    role=dialog    detached

I set the price of "${symbol}" to "${price}" by hand
    Click    role=button[name=/^${symbol}/]
    Click    role=button[name="Zadať cenu ručne"]
    ${form}=    Set Variable    role=dialog[name="Cena — ${symbol}"]
    Fill Text    ${form} >> role=textbox[name="Cena za kus (EUR)"]    ${price}
    Click    role=button[name="Uložiť cenu"]
    Wait For Elements State    ${form}    detached
    Keyboard Key    press    Escape
    Wait For Elements State    role=dialog    detached

The position "${symbol}" shows "${text}"
    Wait Until Keyword Succeeds    10s    250ms
    ...    Text Of "role=button[name=/^${symbol}/] >> nth=0 >> xpath=ancestor::li[1]" Shows "${text}"

I delete every holding "${symbol}"
    I am on    /financie/investicie
    Expand "Predané" if it is collapsed
    Expand "Archivované" if it is collapsed
    WHILE    True    limit=10
        ${count}=    Get Element Count    role=button[name=/^${symbol}/]
        IF    ${count} == 0    BREAK
        Click    role=button[name=/^${symbol}/] >> nth=0
        ${sheet}=    Set Variable    role=dialog
        WHILE    True    limit=20
            ${trades}=    Get Element Count    ${sheet} >> role=button[name="Zmazať" s]
            IF    ${trades} == 0    BREAK
            Click    ${sheet} >> role=button[name="Zmazať" s] >> nth=0
            Click    ${sheet} >> role=button[name=/^(Zmazať aj transakciu\\?|Naozaj zmazať\\?)$/] >> nth=0
            Wait For Condition    Element Count    ${sheet} >> role=button[name="Zmazať" s]    ==    ${trades - 1}
        END
        Click    ${sheet} >> role=button[name="Zmazať aktívum"]
        Click    ${sheet} >> role=button[name="Naozaj zmazať?"]
        Wait For Elements State    role=dialog    detached
        Wait For Condition    Element Count    role=button[name=/^${symbol}/]    ==    ${count - 1}
    END

# --- Plan ------------------------------------------------------------------------------------------------------

I plan "${monthly}" a month, all of it to the savings goal "${goal}"
    I am on    /financie/plan
    Click    role=button[name=/^(Vytvoriť plán|Upraviť plán)$/] >> nth=0
    ${form}=    Set Variable    role=dialog[name=/plán$/]
    Fill Text    ${form} >> role=textbox[name="Mesačne"]    ${monthly}
    # Rows left from earlier runs point at deleted targets: start from one row.
    WHILE    True    limit=10
        ${rows}=    Get Element Count    ${form} >> role=button[name=/^Odobrať/]
        IF    ${rows} <= 1    BREAK
        Click    ${form} >> role=button[name=/^Odobrať/] >> nth=0
    END
    Click    ${form} >> role=combobox[name="Kam — riadok 1"]
    Click    role=option[name="${goal} (sporenie)"]
    Fill Text    ${form} >> role=textbox[name="Podiel — ${goal}"]    100
    Click    ${form} >> role=button[name="Uložiť plán"]
    Wait For Elements State    role=dialog    detached

The plan says "${goal}" is missing "${amount}"
    ${text}=    Get Text    css=li:has-text("${goal}") >> nth=0
    Should Contain    ${text}    chýba
    Should Match Money    ${text}    ${amount}

I pay the planned amount into "${goal}"
    Click    css=li:has-text("${goal}") >> nth=0 >> role=button[name="Vklad — ${goal}"]
    ${form}=    Set Variable    role=dialog[name="Vklad — ${goal}"]
    Get Property    ${form} >> role=textbox[name="Suma"]    value    !=    ${EMPTY}
    Click    ${form} >> role=button[name="Zapísať vklad"]
    Wait For Elements State    role=dialog    detached

The plan for this month is complete
    Wait For Elements State    text=/Všetko splnené/    visible
