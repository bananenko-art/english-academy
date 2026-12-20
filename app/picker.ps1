$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
Add-Type -AssemblyName System.Windows.Forms
[Windows.Forms.Application]::EnableVisualStyles()
$owner = [Windows.Forms.Form]::new()
$owner.TopMost = $true
$owner.ShowInTaskbar = $false
$owner.Opacity = 0
if ($mode -eq 'folder') {
    $picker = [Windows.Forms.FolderBrowserDialog]::new()
    $picker.Description = 'English Academy — выберите папку для Word и Excel'
} else {
    $picker = [Windows.Forms.OpenFileDialog]::new()
    $picker.Title = 'Выберите документ «Профиль ученика»'
    $picker.Filter = 'Профиль ученика (*.docx)|*.docx'
}
try {
    if ($mode -eq 'check') {
        [Console]::Write('Проверка')
    } else {
        $owner.Show()
        $owner.Activate()
        if ($picker.ShowDialog($owner) -eq [Windows.Forms.DialogResult]::OK) {
            if ($mode -eq 'folder') {
                [Console]::Write($picker.SelectedPath)
            } else {
                [Console]::Write($picker.FileName)
            }
        }
    }
} finally {
    $picker.Dispose()
    $owner.Dispose()
}
