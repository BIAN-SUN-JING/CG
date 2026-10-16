$ErrorActionPreference = 'Stop'

$reportPath = 'D:\CG\cg3\实验2_WebGL层级Cube与弯曲控制_实验报告.docx'
$renderPath = 'D:\CG\cg3\report_work\code-font-render-1'
$pdfPath = Join-Path $renderPath 'report.pdf'

$resolvedWork = [System.IO.Path]::GetFullPath('D:\CG\cg3\report_work')
$resolvedRender = [System.IO.Path]::GetFullPath($renderPath)
if (-not $resolvedRender.StartsWith($resolvedWork, [System.StringComparison]::OrdinalIgnoreCase)) {
    throw "Render directory is outside report_work: $resolvedRender"
}

if (Test-Path -LiteralPath $renderPath) {
    Remove-Item -LiteralPath $renderPath -Recurse -Force
}
New-Item -ItemType Directory -Path $renderPath | Out-Null

$word = $null
$document = $null
try {
    $word = New-Object -ComObject Word.Application
    $word.Visible = $false
    $word.DisplayAlerts = 0
    $document = $word.Documents.Open($reportPath, $false, $true)
    $document.ExportAsFixedFormat($pdfPath, 17)
}
finally {
    if ($null -ne $document) {
        $document.Close($false)
        [System.Runtime.InteropServices.Marshal]::ReleaseComObject($document) | Out-Null
    }
    if ($null -ne $word) {
        $word.Quit()
        [System.Runtime.InteropServices.Marshal]::ReleaseComObject($word) | Out-Null
    }
    [GC]::Collect()
    [GC]::WaitForPendingFinalizers()
}

Write-Output $pdfPath
