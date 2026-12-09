@echo off
setlocal
set "DIR=%~dp0"
set "MAVEN_BIN=C:\Users\ha\.m2\wrapper\dists\apache-maven-3.9.6-bin\3311e1d4\apache-maven-3.9.6\bin\mvn.cmd"
if exist "%MAVEN_BIN%" (
    call "%MAVEN_BIN%" %*
) else (
    java "-Dmaven.multiModuleProjectDirectory=%DIR:~0,-1%" -cp "%DIR%.mvn\wrapper\maven-wrapper.jar" org.apache.maven.wrapper.MavenWrapperMain %*
)
