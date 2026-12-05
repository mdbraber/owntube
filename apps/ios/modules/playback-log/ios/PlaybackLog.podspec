Pod::Spec.new do |s|
  s.name           = 'PlaybackLog'
  s.version        = '1.0.0'
  s.summary        = "AVPlayer's error log, for messages that say what failed"
  s.author         = 'OwnTube'
  s.homepage       = 'https://github.com/mdbraber/owntube'
  s.license        = 'UNLICENSED'
  s.platforms      = { :ios => '17.0' }
  s.source         = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = '**/*.swift'
end
