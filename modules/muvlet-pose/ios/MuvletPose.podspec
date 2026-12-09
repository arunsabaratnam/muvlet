Pod::Spec.new do |s|
  s.name = 'MuvletPose'
  s.version = '1.0.0'
  s.summary = 'Private on-device camera pose detection for Muvlet'
  s.description = 'AVFoundation preview and Apple Vision landmarks; no media recording.'
  s.license = { :type => 'MIT' }
  s.author = 'Muvlet'
  s.homepage = 'https://github.com/arunsabaratnam/muvlet'
  s.platforms = { :ios => '16.4' }
  s.source = { :git => 'https://github.com/arunsabaratnam/muvlet.git' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.frameworks = 'AVFoundation', 'Vision', 'ImageIO'
  s.source_files = '**/*.{h,m,mm,swift}'
  s.swift_version = '5.9'
end
