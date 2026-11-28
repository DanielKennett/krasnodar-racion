param([Parameter(Mandatory)][string]$InterfaceAlias,[Parameter(Mandatory)][string]$HomeSubnet)
$ErrorActionPreference = 'Stop'
$ruleName = 'KrasnodarRacionHomeCart'
if (-not (Get-NetFirewallRule -Name $ruleName -ErrorAction SilentlyContinue)) {
    New-NetFirewallRule -Name $ruleName -DisplayName 'Krasnodar Racion - home Wi-Fi cart' -Direction Inbound -Action Allow -Protocol TCP -LocalPort 34179 -InterfaceAlias $InterfaceAlias -RemoteAddress $HomeSubnet -Program (Get-Command node.exe).Source -Profile Any | Out-Null
}
