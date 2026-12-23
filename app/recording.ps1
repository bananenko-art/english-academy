$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
[Console]::InputEncoding = [System.Text.UTF8Encoding]::new($false)
$request = [Console]::In.ReadToEnd() | ConvertFrom-Json
$synth = [System.Speech.Synthesis.SpeechSynthesizer]::new()
$wave = [System.IO.MemoryStream]::new()
function ConvertTo-XmlText($value) {
    [System.Security.SecurityElement]::Escape(($value -replace '[\x00-\x08\x0B\x0C\x0E-\x1F]', ' '))
}
try {
    $language = $request.locale.Split('-')[0]
    $compatible = @($synth.GetInstalledVoices() | Where-Object {
        $_.Enabled -and $_.VoiceInfo.Culture.TwoLetterISOLanguageName -eq $language
    } | Sort-Object @{Expression = { $_.VoiceInfo.Culture.Name -ne $request.locale }}, @{Expression = { $_.VoiceInfo.Name }} |
        ForEach-Object { $_.VoiceInfo })
    # Exit code 2: no voice is installed for this language.
    if (!$compatible.Count) { exit 2 }

    $speakers = [System.Collections.Generic.List[string]]::new()
    foreach ($turn in $request.turns) {
        if (!$speakers.Contains($turn.speaker)) { $speakers.Add($turn.speaker) }
    }
    $genders = @{}
    foreach ($item in $request.genders.PSObject.Properties) { $genders[$item.Name] = $item.Value }
    $uses = @{}
    foreach ($voice in $compatible) { $uses[$voice.Name] = 0 }
    $chosen = @{}
    $pitch = @{}
    # Speakers whose gender has a free voice choose first.
    foreach ($matching in $true, $false) {
        foreach ($speaker in $speakers) {
            if ($chosen.ContainsKey($speaker)) { continue }
            $same = @($compatible | Where-Object { $_.Gender.ToString() -eq $genders[$speaker] })
            $free = @($same | Where-Object { !$uses[$_.Name] })
            if ($matching -and !$free.Count) { continue }
            if (!$free.Count) { $free = @($compatible | Where-Object { !$uses[$_.Name] }) }
            if (!$free.Count) {
                if (!$same.Count) { $same = $compatible }
                $free = @($same | Sort-Object @{Expression = { $uses[$_.Name] }})
            }
            $voice = $free[0]
            $chosen[$speaker] = $voice.Name
            # Speakers who share a voice differ a little in pitch.
            $pitch[$speaker] = @('+0%', '-12%', '+12%', '-22%')[$uses[$voice.Name] % 4]
            $uses[$voice.Name]++
        }
    }

    $announce = $compatible.Count -eq 1 -and $speakers.Count -gt 1
    $rate = '+0%'
    if ($request.slow) { $rate = '-12%' }
    $ssml = [System.Text.StringBuilder]::new()
    [void]$ssml.AppendFormat('<speak version=''1.0'' xmlns=''http://www.w3.org/2001/10/synthesis'' xml:lang=''{0}''>',
        $compatible[0].Culture.Name)
    $last = $null
    foreach ($turn in $request.turns) {
        $text = $turn.text
        if ($announce -and $turn.speaker -cne $last) { $text = $turn.speaker + '. ' + $text }
        $last = $turn.speaker
        [void]$ssml.AppendFormat('<voice name=''{0}''><prosody rate=''{1}'' pitch=''{2}''>{3}</prosody></voice><break time=''350ms''/>',
            (ConvertTo-XmlText $chosen[$turn.speaker]), $rate, $pitch[$turn.speaker], (ConvertTo-XmlText $text))
    }
    [void]$ssml.Append('</speak>')
    $synth.SetOutputToWaveStream($wave)
    $synth.SpeakSsml($ssml.ToString())
    $synth.SetOutputToNull()
    $bytes = $wave.ToArray()
    [Console]::OpenStandardOutput().Write($bytes, 0, $bytes.Length)
} finally {
    $wave.Dispose()
    $synth.Dispose()
}
