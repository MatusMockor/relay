Pod::Spec.new do |s|
  s.name         = "RelayWorkerGlue"
  s.version      = "0.0.1"
  s.summary      = "Installs op-sqlite, native logging and a CSPRNG into the Relay core worker runtime"
  s.homepage     = "https://relay.invalid"
  s.license      = "UNLICENSED"
  s.authors      = "Relay"
  s.platforms    = { :ios => "16.4" }
  s.source       = { :path => "." }
  s.source_files = "**/*.{h,m,mm}"
  s.frameworks   = "Security"
  install_modules_dependencies(s)
  s.dependency "RNWorklets"
  s.dependency "op-sqlite"
end
